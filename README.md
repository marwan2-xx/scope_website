# Scope

Scope is a MERN web application for sharing gameplay highlights and livestreams. Viewers can search and filter clips and creator profiles, watch the Shorts feed, browse live creators, and comment or react. Creators can upload MP4 drafts, edit clips (cuts, captions, audio censorship beep ranges, blur regions, and borders), publish transcoded HLS streams with generated thumbnails, manage their library, track engagement in Creator Analytics, customize content preferences, and broadcast live. Admins can moderate clips across the platform.

## Branch overview

Scope maintains two branches with different hosting and streaming configurations:

- **`main` branch (local development & local media server hosting):** Intended for running the full stack locally with local filesystem media storage (`server/uploads/`), local MongoDB and Redis, and optional local OBS Studio streaming via RTMP/HLS.
- **`deployment` branch (hosted course deployment):** Configured for MongoDB Atlas, Render (Docker API + FFmpeg/FFprobe), hosted Redis (Upstash or Render Key Value), Vercel (React/Vite frontend), and a private Cloudflare R2 Standard bucket (with optional direct playback via Cloudflare Worker). The OBS streaming feature is hidden from users in this branch.

---

## `main` branch (local setup)

Install a current Node.js LTS release with npm, MongoDB, Redis, and FFmpeg with FFprobe. Start MongoDB and Redis before starting Scope. OBS Studio is required only for local OBS broadcasts. Browser broadcasts require Agora project credentials.

From the repository root, install the three locked dependency sets:

```sh
npm ci
npm --prefix server ci
npm --prefix client ci
```

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Set `MONGO_URI` and `REDIS_HOST`/`REDIS_PORT` to your running services, and replace the example `JWT_SECRET` with a private random value. You can generate one with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

For browser streaming, set `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE`. If you change the default URLs, keep `CLIENT_URL` and `VITE_API_URL` aligned with the actual frontend and API origins.

Open two terminals from the repository root:

```sh
# Terminal 1
npm --prefix server run dev

# Terminal 2
npm --prefix client run dev
```

Open http://localhost:5173. The API health check is http://localhost:5000/api/health. To build the frontend for release, run `npm --prefix client run build`.

### OBS streaming feature (`main` branch only)

The OBS streaming feature is intended for local media server hosting via the bundled RTMP server (`node-media-server`) and FFmpeg HLS packaging, though it can be integrated with **Agora.io** as a paid service for hosted ingest. It is only used in the `main` branch version; the `deployment` branch version hides it from users (`ENABLE_OBS` is disabled when `NODE_ENV=production` and `VITE_ENABLE_OBS` is gated to development builds).

To enable local OBS streaming on `main`:

1. Set `ENABLE_OBS=true` in `server/.env` and `VITE_ENABLE_OBS=true` in `client/.env`, then restart both development servers.
2. Run the Scope backend on the same machine as OBS. Put FFmpeg on your `PATH`, or set `FFMPEG_PATH` in `server/.env` to the full path to `ffmpeg.exe` (with `ffprobe.exe` in the same folder). Scope uses that installation for OBS, clip transcoding, and clip editing. Restart the backend after switching installations.
3. The backend listens for OBS on `rtmp://localhost:1935/live` (configurable via `RTMP_PORT`) and serves HLS through the normal Scope API host (`/live/:id/index.m3u8`).
4. On Scope's **Live** page, choose **OBS Studio** and select **Get OBS stream key**.
5. In OBS, open **Settings → Stream**, select **Custom**, and paste the server and stream key from Scope. Leave **Use authentication** unchecked.
6. Use H.264 video, AAC audio, and a two-second keyframe interval.
7. Select **Start Streaming** in OBS, give the HLS playlist a few seconds to build, then select **Go live** in Scope. **End stream** removes the broadcast, revokes its key, and closes its OBS connection.

---

## `deployment` branch (hosted setup)

The `deployment` branch packages the backend with Docker (`server/Dockerfile`, which installs FFmpeg and FFprobe) and uses Cloudflare R2 for persistent media storage instead of the local filesystem.

See [the deployment runbook](docs/deployment.md) for full step-by-step instructions covering:

- **MongoDB Atlas** for database hosting and migrating existing local data.
- **Render** (Free Web Service, Docker runtime) for the Express API and BullMQ transcode worker, paired with **Upstash Redis** (`REDIS_URL` with `rediss://`) or Render Key Value (`REDIS_HOST`/`REDIS_PORT`).
- **Vercel** for the React/Vite frontend (`VITE_API_URL` pointing to Render, `VITE_MEDIA_URL` optional for Worker playback).
- **Cloudflare R2** private Standard bucket (`R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) with built-in request/storage budgeting (`r2budgets` collection).
- **Cloudflare Worker** (`cloudflare/media-worker.mjs`) for optional direct playback of HLS playlists, segments, thumbnails, and avatars (`R2_DIRECT_PLAYBACK=true` on Render and `VITE_MEDIA_URL` on Vercel).

### Key differences from `main`

- **OBS streaming is hidden from users:** Production builds expose camera and microphone broadcasting (via Agora) only.
- **Object storage:** Uploads, transcoded HLS assets, thumbnails, and avatars are stored in Cloudflare R2 rather than served from `server/uploads/`.
- **Hosted Redis & worker tuning:** When `REDIS_URL` is set, the BullMQ transcode worker adjusts `drainDelay`, `lockDuration`, and `stalledInterval` for remote Redis usage.
- **Environment-specific scripts:** Migration and thumbnail backfill utilities run against the configured `MONGO_URI` and R2 bucket (see below).

---

## Useful server scripts

Run these from the `server` directory (or via `npm --prefix server run <script>` from the repo root):

- `npm run dev` — Start the API and worker with `nodemon`.
- `npm start` — Start the API and worker with `node`.
- `npm run make-admin -- account@example.com` — Promote an existing Scope account to `admin` against the configured database.
- `npm run migrate-uploads` — Copy local `uploads/raw`, `uploads/media`, and `uploads/avatars` into the configured Cloudflare R2 bucket while tracking hashes and R2 budget usage (`deployment`).
- `npm run backfill-thumbnails` — Generate missing thumbnail JPEGs for published clips from their HLS playlists or source files.

## Content moderation

Register the account through Scope, then run `npm run make-admin -- account@example.com` in the `server` directory against the intended database. Sign in again and choose **Content moderation** from the profile menu to search, edit, or delete clips from any creator.

## Database design

See [MongoDB collections, fields, and relationships](docs/database-design.md).

## Team members

Add the three team members’ names and actual contributions before submission.
