'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_AGE_DAYS = Number(process.env.MAX_AGE_DAYS) || 0; // 0 = keep all encrypted blobs
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type'
};
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');

if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

// In-memory sessions and SSE subscribers
const sessions = new Map(); // token -> { room, createdAt, lastMsgAt, burstStart, burstCount }
const subscribers = new Map(); // room -> Set<res>

function safeRoom(code) {
  const c = String(code || '').trim().toUpperCase();
  return /^[A-Z0-9]{6,12}$/.test(c) ? c : null;
}

function roomPath(room) {
  return path.join(DATA, room + '.json');
}

function loadRoom(room) {
  try {
    return JSON.parse(fs.readFileSync(roomPath(room), 'utf8'));
  } catch {
    return null;
  }
}

function saveRoom(room, obj) {
  const tmp = roomPath(room) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, roomPath(room));
}

function hashPass(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32).toString('hex');
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, CORS));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

function getToken(req, url) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return url.searchParams.get('token') || '';
}

function authSession(req, url) {
  const token = getToken(req, url);
  const s = sessions.get(token);
  if (!s) return null;
  return { token, ...s };
}

function broadcast(room, message) {
  const set = subscribers.get(room);
  if (!set) return;
  const json = JSON.stringify(message);
  const sse = 'event: message\ndata: ' + json + '\n\n';
  const frame = wsFrame(json);
  for (const client of set) {
    try {
      if (client.ws) client.socket.write(frame);
      else client.write(sse);
    } catch { /* ignore dead sockets */ }
  }
}

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function wsFrame(str) {
  const data = Buffer.from(str);
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, data]);
}
function wsPong() { return Buffer.from([0x8a, 0]); }
function handleWsData(client, chunk) {
  client.buf = Buffer.concat([client.buf, chunk]);
  while (client.buf.length >= 2) {
    const b0 = client.buf[0], b1 = client.buf[1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (client.buf.length < 4) return;
      len = client.buf.readUInt16BE(2); offset = 4;
    } else if (len === 127) {
      if (client.buf.length < 10) return;
      len = Number(client.buf.readBigUInt64BE(2)); offset = 10;
    }
    const maskOffset = offset;
    if (masked) offset += 4;
    if (client.buf.length < offset + len) return;
    let payload = client.buf.subarray(offset, offset + len);
    if (masked) {
      const mask = client.buf.subarray(maskOffset, maskOffset + 4);
      payload = Buffer.from(payload);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    }
    client.buf = client.buf.subarray(offset + len);
    if (opcode === 0x8) { client.socket.end(); return; }
    if (opcode === 0x9) { client.socket.write(wsPong()); }
    // Room auth is already checked at upgrade; client frames are heartbeat/close only.
  }
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC, rel));
  if (!filePath.startsWith(PUBLIC)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isShell = ext === '.html';
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': isShell ? 'no-store' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self' ws: wss: https://api.open-meteo.com https://geocoding-api.open-meteo.com; manifest-src 'self'; base-uri 'self'; form-action 'self'"
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true });
    }

    // Join / create a room. Messages are end-to-end encrypted by the client;
    // the server only stores a salted hash of the passphrase for access control.
    if (req.method === 'POST' && pathname === '/api/room/join') {
      const body = await readBody(req);
      const room = safeRoom(body.room);
      const passphrase = String(body.passphrase || '');
      if (!room || passphrase.length < 4 || passphrase.length > 200) {
        return sendJson(res, 400, { error: 'Invalid room code or passphrase.' });
      }
      let data = loadRoom(room);
      if (data) {
        const attempt = Buffer.from(hashPass(passphrase, data.salt), 'hex');
        const expected = Buffer.from(data.verifier, 'hex');
        if (attempt.length !== expected.length || !crypto.timingSafeEqual(attempt, expected)) {
          return sendJson(res, 401, { error: 'Wrong room code or passphrase.' });
        }
      } else {
        const salt = crypto.randomBytes(16).toString('hex');
        data = {
          room,
          salt,
          verifier: hashPass(passphrase, salt),
          created: Date.now(),
          messages: []
        };
        saveRoom(room, data);
      }
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, {
        room,
        createdAt: Date.now(),
        burstStart: Date.now(),
        burstCount: 0
      });
      return sendJson(res, 200, { token, room });
    }

    if (req.method === 'GET' && pathname === '/api/messages') {
      const s = authSession(req, url);
      if (!s) return sendJson(res, 401, { error: 'Session expired.' });
      const data = loadRoom(s.room);
      if (!data) return sendJson(res, 404, { error: 'Room missing.' });
      const after = Number(url.searchParams.get('after') || 0) || 0;
      const messages = data.messages.filter((m) => m.id > after).slice(-500);
      return sendJson(res, 200, { messages, now: Date.now() });
    }

    if (req.method === 'POST' && pathname === '/api/messages') {
      const s = authSession(req, url);
      if (!s) return sendJson(res, 401, { error: 'Session expired.' });
      const body = await readBody(req);
      const sender = String(body.sender || '').trim().slice(0, 40);
      const deviceId = String(body.deviceId || '').slice(0, 64);
      const ct = String(body.ct || '');
      const iv = String(body.iv || '');
      if (!sender || !/^[A-Za-z0-9+/=]{4,3000000}$/.test(ct) || !/^[A-Za-z0-9+/=]{12,32}$/.test(iv)) {
        return sendJson(res, 400, { error: 'Invalid message.' });
      }
      // Simple rate limit: 25 messages per minute
      const now = Date.now();
      if (now - s.burstStart > 60000) { s.burstStart = now; s.burstCount = 0; }
      if (++s.burstCount > 25) return sendJson(res, 429, { error: 'Slow down a little.' });

      const data = loadRoom(s.room);
      if (!data) return sendJson(res, 404, { error: 'Room missing.' });
      const lastId = data.messages.length ? data.messages[data.messages.length - 1].id : 0;
      const message = { id: lastId + 1, ts: now, sender, deviceId, iv, ct, kind: body.kind === 'image' ? 'image' : 'text' };
      data.messages.push(message);
      if (data.messages.length > 1000) data.messages = data.messages.slice(-1000);
      if (MAX_AGE_DAYS > 0) {
        const cutoff = now - MAX_AGE_DAYS * 86400000;
        data.messages = data.messages.filter((m) => m.ts >= cutoff);
      }
      saveRoom(s.room, data);
      broadcast(s.room, message);
      return sendJson(res, 201, { message });
    }

    // Server-sent events for near-instant delivery
    if (req.method === 'GET' && pathname === '/api/events') {
      const s = authSession(req, url);
      if (!s) return sendJson(res, 401, { error: 'Session expired.' });
      res.writeHead(200, Object.assign({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      }, CORS));
      res.write('event: ready\ndata: {}\n\n');
      const client = { ws: false, write: (s) => res.write(s) };
      if (!subscribers.has(s.room)) subscribers.set(s.room, new Set());
      subscribers.get(s.room).add(client);
      const heartbeat = setInterval(() => {
        try { res.write(': ping\n\n'); } catch { /* ignore */ }
      }, 20000);
      req.on('close', () => {
        clearInterval(heartbeat);
        const set = subscribers.get(s.room);
        if (set) { set.delete(client); if (!set.size) subscribers.delete(s.room); }
      });
      return;
    }

    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found.' });
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end('Method not allowed'); return;
    }
    return serveStatic(req, res, url);
  } catch (err) {
    console.error('[error]', err.message);
    if (!res.headersSent) sendJson(res, 500, { error: 'Server error.' });
    else res.end();
  }
});

// WebSocket upgrade for real-time delivery (works through Cloudflare Tunnels)
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const s = authSession(req, url);
  if (url.pathname !== '/api/ws' || !s || !req.headers['sec-websocket-key']) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.end();
    return;
  }
  const accept = crypto.createHash('sha1')
    .update(req.headers['sec-websocket-key'] + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  const client = { ws: true, socket, buf: Buffer.alloc(0) };
  if (!subscribers.has(s.room)) subscribers.set(s.room, new Set());
  subscribers.get(s.room).add(client);
  const ping = setInterval(() => {
    try { socket.write(Buffer.from([0x89, 0])); } catch { /* ignore */ }
  }, 25000);
  socket.on('data', (chunk) => handleWsData(client, chunk));
  if (head && head.length) handleWsData(client, head);
  const cleanup = () => {
    clearInterval(ping);
    const set = subscribers.get(s.room);
    if (set) { set.delete(client); if (!set.size) subscribers.delete(s.room); }
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, HOST, () => {
  console.log(`Weather running on http://${HOST}:${PORT}`);
});
