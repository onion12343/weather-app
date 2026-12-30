# Building the Weather APK online (free + signed)

You don't need Android Studio. Push this folder to GitHub and let a free cloud runner compile and **sign** the APK.

## Option 1 — GitHub Actions (recommended, 100% free)

Public GitHub repos get **unlimited free Actions minutes** [4](https://github.com/pielit/free-apk-build-guide). The included workflow generates a signing keystore, builds a signed release APK, verifies the signature with `apksigner`, and gives you a download link.

1. Create a **public** GitHub repository (e.g. `weather-app`).
2. Upload the contents of `stealth-chat/` to that repo (including `.github/workflows/build-apk.yml`, `public/`, and `mobile/`). Don't upload `node_modules/`, `mobile/android/build/`, or `.gradle/`.
3. Go to the **Actions** tab → **Build signed Weather APK** → **Run workflow** (it also runs automatically on push to `main`).
4. Wait ~5–10 minutes, then download **Weather-signed-APK** from the Artifacts section at the bottom of the run.
5. Send `app-release.apk` to both phones, enable **Install unknown apps** for your file manager/browser, and install.

The APK is signed with a key generated on the runner. That's enough for sideloading on both phones. (If you later rebuild with the workflow, the key is new, so uninstall the old APK first before installing the new one — or store your own keystore in GitHub Secrets to keep the same signature.)

## Option 2 — Codemagic (free plan, web UI)

[Codemagic](https://codemagic.io) has a free tier with unlimited apps and built-in Android code signing [1](https://blog.codemagic.io/android-github-actions/): connect the same GitHub repo, select **Capacitor / Android**, set project root to `mobile`, set `npm install && npm run sync` as a pre-build script, choose JDK 21, and start a build. It can generate a keystore on the runner or use one you upload.

Avoid random "free online APK compiler" websites — you'd be uploading your source (and any keys) to an unknown third party. GitHub Actions and Codemagic are reputable and actually free.

## First-time setup on the phones

1. Open the Weather app — it shows live local weather from Open-Meteo (no API key needed). Tap the location icon to search other cities.
2. Do the unlock sequence: **Settings ×3 → Profile ×1** within 5 seconds.
3. On one phone tap **Create a new room**, set a name, and **Open messages**.
4. **Options → Server address** is already filled with the deployed Cloudflare Worker URL (`https://weather-relay.kurtdanielrobinion.workers.dev`) in this copy — just check it matches on **both** phones and tap **Save**.
5. Share the room code, passphrase, and tap sequence. Enter them on the second phone and tap **Open messages**.
6. In **Options → Weather alerts → Enable weather alerts**, grant notification permission on both phones so incoming messages show as weather notifications.

To change the Cloudflare URL later, unlock → Options → Server address → Save (no rebuild needed).

## What's in this folder

- `capacitor.config.json` — app name "Weather", `androidScheme: https` (so the local WebView is a secure context and `crypto.subtle` encryption works).
- `www/` — **generated, not committed** (gitignored): `npm run sync` copies the shared `../public/` app here, then `cap sync android` copies it into `android/app/src/main/assets/public/` (a synced copy is also committed there as a fallback). The GitHub Actions APK build runs the same sync before Gradle.
- `android/` — generated Capacitor Android project with a plain Weather icon, `POST_NOTIFICATIONS` permission, and `allowBackup="false"` so encrypted history isn't backed up to Google Drive.
- `sync-web.js` — copies `../public` into `www` before `cap sync`.
