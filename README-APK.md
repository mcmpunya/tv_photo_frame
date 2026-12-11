# TV Photo Frame — deliverables

## Files

- `TVPhotoFrame.apk` — sideloadable Android TV / Xiaomi TV app (WebView shell, Android 5.0+)
- `TVPhotoFrame.apk.idsig` — apksigner signature file (keep next to the APK)
- `tv-photo-frame-source.zip` — full gallery source code to host yourself
- `SELF-HOST.md` — step-by-step guide for hosting the gallery on your own computer

## Hosting: use your own computer (recommended)

The chat preview URL was temporary — it is no longer reachable from the TV.
Host the gallery on a computer in the same Wi-Fi as the TV:

1. Unzip `tv-photo-frame-source.zip`, then on that computer:
   `npm install` → `npm run host:build` → `npm run host:start`
2. Find the computer's LAN IP (Windows: `ipconfig`) — e.g. `192.168.1.20`
3. On the TV app press **MENU** and enter `192.168.1.20:3000`
   (`http://` is added automatically for home-network addresses)

Full details, firewall help and troubleshooting: see **SELF-HOST.md**.

## What's new: My Photos (view your own photos)

1. **On the TV**: the home screen has a **My Photos** row. Press OK on
   **Add photos** and a QR code appears.
2. **On your phone**: scan the QR code (or open `http://<computer-ip>:3000/upload`),
   pick photos from your gallery, upload.
3. Photos appear on the TV within seconds (auto-refresh every 20 s). Press OK
   on the *My Photos* tile — or any photo tile — to start your own slideshow
   with the same transitions / Ken Burns / B&W settings.
4. Manage or remove photos anytime from the phone (`/upload` page).

Formats: JPG, PNG, WebP, GIF, AVIF, HEIC (iPhone photos are auto-converted) ·
up to 30 MB each · up to 500 photos.

The APK also bridges `<input type="file">` to the Android system picker, so
on TVs with a file manager / media picker you can upload photos directly from
TV storage or a USB drive.

## Install the APK on a Xiaomi TV

1. Copy `TVPhotoFrame.apk` to a USB stick.
2. On the TV: Settings → Account & Security (or Device Preferences) →
   **Install unknown apps** → allow your file manager.
3. Open the file manager, install the APK.
4. Launch **TV Photo Frame** — the setup screen asks for the gallery address
   once (e.g. `192.168.1.20:3000` after self-hosting). Press OK on the address
   field to open the TV's on-screen keyboard — D-pad to move, OK to pick
   letters — or use the Mi Remote app's keyboard or a USB keyboard.
5. **Sending photos from your phone**: on the TV go to **My Photos →
   Add photos** and scan the QR with your phone (phone and TV on the same
   Wi-Fi). Photos go over your home network and appear on the TV within
   seconds.

## Remote controls

| Key | Action |
|-----|--------|
| Arrows / D-pad | Navigate tiles · switch photos in slideshow |
| OK / Enter | Select · pause/resume slideshow |
| Back | Close dialog · exit slideshow · leave app |
| MENU | Reopen the gallery address setup |
