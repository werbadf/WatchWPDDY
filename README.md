# WatchWPDDY

WatchWPDDY — real-time watch party web app with internal accounts, rooms, synchronized playback, chat, reactions, friends, notifications and video queue.

## Requirements
- Node.js 20+
- Docker + Docker Compose

## Local run
1. Start PostgreSQL: `docker compose up -d postgres`
2. Copy `server/.env.example` to `server/.env`
3. From project root: `npm install`
4. Generate Prisma client: `npm run db:generate`
5. Run migrations: `npm run db:migrate`
6. Seed demo data (optional): `npm run db:seed`
7. Start frontend + backend: `npm run dev`
8. Open `http://localhost:5173`

Backend API: `http://localhost:3001`

## Production-ish local build
`npm run build`

Then set `CLIENT_DIST=../client/dist` (or use the default layout) and run:
`npm start`

## Environment
See `server/.env.example`.

## Notes on video providers
- YouTube: synchronized through the official IFrame Player API.
- Direct MP4/WebM/OGG: synchronized with native HTML5 video.
- VK/VK Video/Twitch: URL detection and embed are included; actual embed behavior depends on the source's current embed policy. They are not proxied or downloaded.

The app never downloads third-party videos and does not attempt to bypass DRM or embedding restrictions.
