// Cloudflare Worker + SQLite-backed Durable Object for the Weather relay.
// Static files come from ../public; only encrypted ciphertext ever touches this server.

import { DurableObject } from 'cloudflare:workers';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type'
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, CORS)
  });
}
function normRoom(code) {
  const c = String(code || '').trim().toUpperCase();
  return /^[A-Z0-9]{6,12}$/.test(c) ? c : null;
}
function hex(bytes) { return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function unhex(str) { return new Uint8Array(str.match(/../g).map((h) => parseInt(h, 16))); }
function randomHex(n) { return hex(crypto.getRandomValues(new Uint8Array(n))); }

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (url.pathname === '/api/health') return json({ ok: true });

    if (url.pathname === '/api/room/join' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
      const room = normRoom(body.room);
      const pass = String(body.passphrase || '');
      if (!room || pass.length < 4 || pass.length > 200) return json({ error: 'Invalid room code or passphrase.' }, 400);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
      return stub.fetch('https://room/join', {
        method: 'POST',
        body: JSON.stringify({ passphrase: pass })
      });
    }

    const auth = request.headers.get('Authorization') || url.searchParams.get('token') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : auth;
    const room = normRoom(token.split('.')[0]);
    if (!room) return json({ error: 'Session expired.' }, 401);

    const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
    const headers = { Authorization: 'Bearer ' + token };
    if (request.headers.get('Upgrade')) headers.Upgrade = request.headers.get('Upgrade');
    return stub.fetch('https://room' + url.pathname + url.search, {
      method: request.method,
      headers,
      body: (request.method === 'POST') ? await request.text() : undefined
    });
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, ts INTEGER, sender TEXT, deviceId TEXT, kind TEXT, iv TEXT, ct TEXT)');
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, created INTEGER)');
  }

  getMeta(k) {
    const row = this.ctx.storage.sql.exec('SELECT v FROM meta WHERE k = ?', k).one();
    return row ? row.v : null;
  }
  setMeta(k, v) { this.ctx.storage.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, v); }

  async pbkdf2(pass, saltHex) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      // Server-side access check only; 10k iterations stays within the Workers
      // Free plan 10ms CPU budget. The E2E message key uses 150k client-side.
      { name: 'PBKDF2', salt: unhex(saltHex), iterations: 10000, hash: 'SHA-256' }, key, 256
    );
    return hex(new Uint8Array(bits));
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/join' && request.method === 'POST') {
      const { passphrase } = await request.json();
      let salt = this.getMeta('salt');
      let verifier = this.getMeta('verifier');
      if (!salt || !verifier) {
        salt = randomHex(16);
        verifier = await this.pbkdf2(passphrase, salt);
        this.setMeta('salt', salt);
        this.setMeta('verifier', verifier);
      } else {
        const attempt = await this.pbkdf2(passphrase, salt);
        if (attempt !== verifier) return json({ error: 'Wrong room code or passphrase.' }, 401);
      }
      const token = this.roomName + '.' + randomHex(32);
      this.ctx.storage.sql.exec('INSERT INTO tokens (token, created) VALUES (?, ?)', token, Date.now());
      return json({ token, room: this.roomName });
    }

    const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const found = this.ctx.storage.sql.exec('SELECT 1 FROM tokens WHERE token = ?', token).one();
    if (!found) return json({ error: 'Session expired.' }, 401);

    if (url.pathname === '/api/messages' && request.method === 'GET') {
      const after = Number(url.searchParams.get('after') || 0) || 0;
      const rows = this.ctx.storage.sql.exec(
        'SELECT id, ts, sender, deviceId, kind, iv, ct FROM messages WHERE id > ? ORDER BY id LIMIT 500', after
      ).toArray();
      return json({ messages: rows, now: Date.now() });
    }

    if (url.pathname === '/api/messages' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
      const sender = String(body.sender || '').trim().slice(0, 40);
      const ct = String(body.ct || '');
      const iv = String(body.iv || '');
      if (!sender || !/^[A-Za-z0-9+/=]{4,3000000}$/.test(ct) || !/^[A-Za-z0-9+/=]{12,32}$/.test(iv)) {
        return json({ error: 'Invalid message.' }, 400);
      }
      const ts = Date.now();
      const kind = body.kind === 'image' ? 'image' : 'text';
      const deviceId = String(body.deviceId || '').slice(0, 64);
      this.ctx.storage.sql.exec(
        'INSERT INTO messages (ts, sender, deviceId, kind, iv, ct) VALUES (?, ?, ?, ?, ?, ?)',
        ts, sender, deviceId, kind, iv, ct
      );
      const row = this.ctx.storage.sql.exec('SELECT * FROM messages ORDER BY id DESC LIMIT 1').one();
      this.ctx.storage.sql.exec('DELETE FROM messages WHERE id <= (SELECT MAX(id) - 1000 FROM messages)');
      const days = Number(this.env.MAX_AGE_DAYS || 0);
      if (days > 0) this.ctx.storage.sql.exec('DELETE FROM messages WHERE ts < ?', ts - days * 86400000);

      // Push ciphertext to every connected WebSocket in this room
      const payload = JSON.stringify(row);
      for (const ws of this.ctx.getWebSockets()) {
        try { ws.send(payload); } catch { /* ignore */ }
      }
      return json({ message: row }, 201);
    }

    if (url.pathname === '/api/ws' && request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    return json({ error: 'Not found.' }, 404);
  }

  get roomName() { return this.ctx.id.name || ''; }

  async webSocketMessage() { /* clients only receive */ }
  async webSocketClose() { /* hibernation cleans up */ }
  async webSocketError() { /* hibernation cleans up */ }
}
