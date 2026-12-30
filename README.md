# Weather

A real, live **Weather app** that doubles as a private two-person chat room. It looks and behaves like an ordinary weather app (actual forecasts from Open-Meteo, city search, hourly and 7-day forecasts, weather tiles), works completely offline for the weather screen once cached, and hides the encrypted chat behind a secret tap sequence. Incoming messages appear as normal **weather notifications** ("It is currently 29° and partly cloudy in Marilao.", "There is a 60% chance of rain in Marilao today.", etc.).

## Default unlock sequence

Within **5 seconds**, tap:

**Settings → Settings → Settings → Profile**

Wrong taps reset silently. Customize it from **Options → Unlock taps** (Settings, Profile, Location, Refresh, Units, up to 8 taps).

## Architecture

```
Weather UI (bundled locally in APK / .exe / PWA)
   ├─ Open-Meteo live forecast (free, no API key, cached locally)
   ├─ Offline: cached forecast, tap pattern, encrypted IndexedDB archive
   └─ Unlocked or background watcher: AES-GCM encrypt → Cloudflare → other device
                                     WebSocket push + polling backup
                                     incoming message → weather-disguised notification
```

- **Client-side encryption**: PBKDF2-HMAC-SHA256 (150k iterations) derives a 256-bit key from `passphrase + "::" + ROOMCODE`; each message and compressed photo is encrypted with AES-256-GCM using a fresh 12-byte IV. The server only stores `{ id, ts, sender, deviceId, kind, iv, ct }` — ciphertext.
- **Local encrypted archive**: every message/photo is stored as ciphertext in IndexedDB on each device and decrypted on unlock, so full history works offline.
- **Weather notifications**: when a message arrives while the chat is covered, a background watcher decrypts it silently, saves it, and fires a weather-styled notification (Web Notification in browser/desktop, `@capacitor/local-notifications` on Android). Enable it in **Options → Weather alerts → Enable weather alerts**, and use **Send a test weather alert** to check.
- **Photos**: resized to max 1280px and compressed to WebP (≤ ~300 KB) before encryption. **Options → Storage on this device** shows usage with auto-pruning by age and a "Delete old media now" button.

## Build the Android APK online (free + signed)

The complete Capacitor Android project is in `mobile/`, plus a ready GitHub Actions workflow in `.github/workflows/build-apk.yml` that generates a keystore, builds a **signed release APK**, verifies the signature, and uploads it as a downloadable artifact. Public GitHub repos get unlimited free Actions minutes.

1. Create a **public** GitHub repo and upload the contents of `stealth-chat/` — only 92 files, so it fits GitHub's 100-file web-upload limit in one go (skip any `node_modules/`, `build/`, or `.gradle/` folders if your local copy has generated them; the generated `mobile/www/` and `desktop/app/` copies are excluded from the zip and recreated by the sync scripts during the build).
2. **Actions → Build signed Weather APK → Run workflow**.
3. Download **Weather-signed-APK** and install `app-release.apk` on both phones (enable "Install unknown apps").

Alternative: **Codemagic** free plan (web UI, built-in code signing) — connect the repo, project root `mobile`, pre-build `npm install && npm run sync`, JDK 21. Detailed steps in `mobile/README.md`.

## Build the Windows .exe

Copy `stealth-chat/` to Windows, install Node 20+, then in `desktop/`:

```bat
npm install
npm run dist:win
```

Installer + portable `.exe` appear in `desktop/dist/`. Put your Cloudflare URL in `desktop/config.json`, or set it in-app under **Options → Server address**.

## Cloudflare backend (static + dynamic)

Cloudflare is **not static-only**. `worker/index.js` is a Worker + SQLite-backed Durable Object: static files from `public/`, one Durable Object per room storing encrypted ciphertext and WebSocket connections (Hibernation API). Free tier includes 100,000 DO requests/day and 5M SQLite row reads/day.

```bash
cd worker
npm install        # installs Wrangler locally (no global install needed)
npx wrangler login # one-time browser authorization
npm run deploy     # prints your https://weather-relay.kurtdanielrobinion.workers.dev URL
```

Or keep `server.js` behind a **Cloudflare Quick Tunnel** (`cloudflared tunnel --url http://localhost:3000`, instant testing, random HTTPS URL) or a **Named Tunnel** (stable domain). All three work with the same app.

## Set up the room

1. Unlock on one device → **Create a new room** → generates room code + passphrase → name yourself → **Open messages**.
2. **Options → Server address** is already filled with the deployed Cloudflare URL (`https://weather-relay.kurtdanielrobinion.workers.dev`) in this copy (required in the APK and .exe; the web/PWA version uses its own origin by default).
3. Share the room code, passphrase, and unlock sequence. Enter them on the second device.
4. Enable **Weather alerts** on both devices.

## Honest limitations

- This hides the chat from a casual glance, not from someone who deliberately inspects the device. If her dad is actively monitoring her phone, weigh the risk of getting caught.
- Android can suspend a backgrounded WebView, which pauses the WebSocket/polling watcher — notifications are reliable while the app is active in the background, not guaranteed after the OS kills it. True always-on alerts would require native push (FCM).
- The room code + passphrase are the keys: anyone with both can decrypt stored messages; there's no forward secrecy.
