# Rod-Khayaa (รถเก็บขยะ) 🚛

Real-time trash truck map and client-side proximity notification Progressive Web App (PWA) built with **React + Vite + Leaflet** and a **zero-database stateless SSE relay server**.

## ✨ Features

- **1:1 Figma Mobile PWA UI**: Built with the `Mitr` Thai typeface and exact Figma states:
  - **Top Notification Permission Banner**: Prompts the user to grant notification permissions (`แจ้งเตือนเมื่อใกล้ฉัน`) and disappears once active.
  - **No-GPS State (`ไม่มีการเข้าถึงตำแหน่ง`)**: Red bottom sheet + red quick-action target button to request `navigator.geolocation`.
  - **Approaching State (`Coming`)**: Displays estimated arrival time (`X นาที` / `X ชั่วโมง`) with orange hourglass icon, live distance (`อยู่ห่างจากคุณ ...`), and directional green truck marker.
  - **Moving Away State (`ไม่ได้กำลังมาทางคุณ`)**: Detects when the truck's heading points away from your location and warns honestly so you can verify on the live map.
- **Food-Delivery-Style Persistent Notification**:
  - Uses a Service Worker (`public/sw.js`) with a fixed notification `tag` and `requireInteraction: true`.
  - Pops down as a heads-up alert when the truck enters your **600m radius**, then silently updates the estimated minutes and distance in-place inside your notification drawer without spamming new alerts—and automatically clears once the truck leaves the radius.
- **Zero Database Architecture + ESP8266 Hardware Ready**:
  - User GPS coordinates never leave the user's device for storage; proximity math (Haversine distance + compass bearing) runs directly in the browser, and the user's geofence radius (`L.circle`) is drawn dynamically in real meters on the map.
  - **ESP8266 GPS Ingestion** (`POST /api/truck/location` or `GET /api/truck/update?lat=...&lng=...`): Ready for an ESP8266 + NEO-6M/M8N GPS tracker inside the trash truck (see `hardware/esp8266_gps_tracker/esp8266_gps_tracker.ino`). Automatically computes compass heading & speed if omitted, and automatically falls back to the **testing route simulator** whenever the ESP8266 hasn't sent a ping in the last 30 seconds.

---

## 🚀 Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Start Vite dev server (includes built-in local route simulation)
npm run dev
```

To test the full production bundle + live SSE relay server locally:

```bash
npm run build
npm start
# Open http://localhost:3000 (Map Viewer)
# Optional: Open http://localhost:3000/?driver=1 on a phone/second tab to broadcast real GPS
```

---

## 🐳 Deploying with Docker (Render Now → VPS Later)

### Option A: Deploy on Render (Free Tier)
1. Push this repository to GitHub.
2. On [Render](https://render.com/), click **New + → Blueprint** (or **Web Service**) and select your repo.
3. Render automatically detects `render.yaml` and `Dockerfile`, builds the container, and gives you an `https://...onrender.com` URL (HTTPS is required by browsers for GPS & Service Worker notifications!).

*(Alternative Serverless Static Hosting)*: Because the frontend includes an automatic client-side route fallback when `/api/truck/stream` is absent, you can also deploy `dist/` (`npm run build`) to any pure Static Host (Render Static Site, Cloudflare Pages, Netlify) if you only want demo simulation without live driver broadcasting.

### Option B: Deploy on Your Own VPS Later
Once you rent a Linux VPS (Ubuntu/Debian) with Docker installed:

```bash
git clone <your-github-repo-url>
cd Rod-Khayaa
docker compose up -d --build
```

Point your domain (via Caddy or Nginx with Let's Encrypt HTTPS) to `http://127.0.0.1:3000`.
