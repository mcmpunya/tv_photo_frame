# Self-Hosting the TV Photo Frame Gallery

Run the gallery on your own computer so the TV always has a stable address.
The chat-sandbox preview URL was temporary and is no longer reachable from
the TV — self-hosting is the reliable way.

## What you need

- A computer (Windows, macOS, or Linux) that can stay switched on
- **Node.js 20 or newer** — free download at https://nodejs.org (the LTS version)
- The TV and that computer connected to the **same Wi-Fi / home network**
- The `tv-photo-frame-source.zip` package (unzipped anywhere, e.g. your Desktop)

## Step 1 — Start the gallery on the computer

Open a terminal (Windows: PowerShell) in the unzipped folder and run:

```
npm install
npm run host:build
npm run host:start
```

When you see:

```
- Local:    http://localhost:3000
- Network:  http://192.168.x.x:3000
```

the gallery is live. **Leave this window open** — closing it stops the gallery.

`host:start` binds to all network interfaces (`-H 0.0.0.0`), so any device on
your home network can reach it.

## Step 2 — Find the computer's address

That `Network:` line from Step 1 is the address the TV needs. If you missed
it, get the computer's LAN IP:

| OS       | Command / place                                          |
|----------|----------------------------------------------------------|
| Windows  | `ipconfig` → "IPv4 Address" (e.g. `192.168.1.20`)        |
| macOS    | `ipconfig getifaddr en0` (or System Settings → Wi-Fi → Details → TCP/IP) |
| Linux    | `hostname -I` (first address)                            |

The address for the TV is: `http://THAT-IP:3000`

## Step 3 — Allow it through the firewall (first time only)

- **Windows**: the first start usually pops up "Windows Defender Firewall has
  blocked some features" → tick **Private networks** → **Allow access**.
  No popup? Run once as Administrator:
  `netsh advfirewall firewall add rule name="TV Photo Frame" dir=in action=allow protocol=TCP localport=3000`
- **macOS**: System Settings → Network → Firewall → Options → allow **node**.
- **Linux**: usually nothing to do. With ufw: `sudo ufw allow 3000`.

## Step 4 — Connect the TV

1. Quick sanity check: open `http://THAT-IP:3000` in your **phone's** browser
   (on the same Wi-Fi). If the phone sees the gallery, the TV will too.
2. On the TV app: press **MENU** on the remote → the setup screen opens.
3. Type the address, e.g. `192.168.1.20:3000` — the app adds `http://`
   automatically for home-network addresses. Press **Connect**.
   (OK on the address field opens the TV's on-screen keyboard; the Mi Remote
   phone-app keyboard or a USB keyboard works too.)
4. Done — the address is remembered across restarts.

## Photos from your phone

- TV: **My Photos → Add photos** → scan the QR with the phone (same Wi-Fi),
  or simply open `http://THAT-IP:3000/upload` on the phone.
- Uploaded photos are stored on the computer, in the project folder under
  `uploads/my-photos/`. Nothing leaves your home network.

## Good to know

- The **Discover** content streams from picsum.photos, so the host computer
  needs normal internet access. **My Photos** is fully local.
- Keep the computer awake: set *Sleep = Never* in power settings, or the TV
  will lose the gallery when it sleeps.
- If the router hands out a new IP after a reboot, the TV needs the new
  address. Reserve the computer's IP in your router (DHCP reservation) once
  and you'll never think about it again.
- **Why not free web hosts (Vercel/Netlify/etc.)?** Their disks are
  ephemeral — every deploy or restart wipes uploaded photos, so "My Photos"
  breaks. Your own computer (or a mini PC / Raspberry Pi / NAS that's always
  on) is the right home for them.

## Troubleshooting "Can't reach the gallery"

1. Is `npm run host:start` still running on the computer?
2. Phone test (Step 4.1) fails too? → firewall (Step 3) or wrong IP (Step 2).
3. Phone works, TV doesn't? → Is the TV really on the same network (not a
   guest network)? Some routers isolate devices ("AP isolation") — disable it
   for your Wi-Fi.
4. IP changed? Re-check Step 2 and press MENU on the TV to update it.

## Rebuilding the APK (optional)

The included `TVPhotoFrame.apk` already accepts any address via MENU — no
rebuild needed. To customize the shell itself, the Android source is in
`android/` and `scripts/build-apk.sh` rebuilds it (needs Android build-tools
r34 + a JDK; see the script header).
