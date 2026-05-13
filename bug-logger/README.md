# 🐛 Bug Logger

Real-time bug logging tool with WebSocket sync and a satisfying gong sound.

## What it does

- Log bugs with title, severity, area, description, and reporter name.
- Hit submit → hear a synthesized gong.
- **Everyone connected sees the bug appear live and hears the gong** (true cross-user, cross-device sync over WebSockets).
- Bugs persist to `bugs.json` on the server, so they survive restarts.
- Connection status indicator + live connected-user count.
- Auto-reconnects if the server restarts.
- Export all bugs as JSON or CSV with one click.
- Clear-all button (synced to everyone).

## Running it locally

Requires Node.js 18+.

```bash
npm install
npm start
```

Open <http://localhost:3000> in your browser. Open it in another browser/tab/device on the same network (use your local IP instead of localhost) and you'll see bugs appear live across all of them.

## How it works

- **`server.js`** — Single Node process serving static files over HTTP and handling WebSocket connections on the same port. Stores bugs in `bugs.json` (debounced writes).
- **`public/index.html`** — Self-contained frontend. Connects via WebSocket, plays a synthesized gong (Web Audio API, no external sound files), auto-reconnects on disconnect.

## Sharing with others on your network

To let teammates connect from their machines:

1. Find your local IP (`ipconfig` on Windows, `ifconfig`/`ip addr` on Linux/macOS).
2. Make sure your firewall allows port 3000.
3. Share `http://YOUR_IP:3000` with them.

## Deploying to the internet

This works on any Node host. Quick options:

- **Fly.io**: `fly launch` → answers default → `fly deploy`. Fly supports WebSockets natively.
- **Render**: connect the repo as a Web Service. Set start command to `npm start`. WebSockets work without extra config.
- **Railway**: same as Render — point at the repo.

For persistence across deploys you'd want to swap `bugs.json` for a real database (SQLite + a mounted volume, or Postgres), but for short-lived testing sessions the JSON file is fine.

## Exporting your data

- `GET /export.json` — downloads all bugs as JSON
- `GET /export.csv` — downloads all bugs as CSV

Both endpoints are linked from the UI as "Export JSON" / "Export CSV" buttons.

## Files

```
bug-logger/
├── server.js          # Node server (HTTP + WebSocket)
├── public/
│   └── index.html     # Frontend (HTML/CSS/JS in one file)
├── package.json
└── bugs.json          # Created on first bug log
```
