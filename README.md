# Scope

Scope is a MERN web application for sharing gameplay highlights and livestreams. Viewers can search and filter clips, watch the Shorts feed, and comment or react. Creators can upload MP4 drafts, edit and publish clips, manage their library, track engagement, and broadcast from a browser or OBS. Admins can moderate clips across the platform.

## Local setup

Install a current Node.js LTS release with npm, MongoDB, Redis, and FFmpeg with FFprobe. Start MongoDB and Redis before starting Scope. OBS Studio is required only for OBS broadcasts. Browser broadcasts require Agora project credentials.

From the repository root, install the three locked dependency sets:

```sh
npm ci
npm --prefix server ci
npm --prefix client ci
```

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Set `MONGO_URI` and `REDIS_HOST`/`REDIS_PORT` to your running services, and replace the example `JWT_SECRET` with a private random value. You can generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. For browser streaming, set `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE`. If you change the default URLs, keep `CLIENT_URL` and `VITE_API_URL` aligned with the actual frontend and API origins.

Open two terminals from the repository root:

```sh
# Terminal 1
npm --prefix server run dev

# Terminal 2
npm --prefix client run dev
```

Open http://localhost:5173. The API health check is http://localhost:5000/api/health. To build the frontend for release, run `npm --prefix client run build`.

## Course deployment

See [the deployment runbook](docs/deployment.md) for Atlas, Render, Vercel, and Oracle Object Storage.

## Database design

See [MongoDB collections, fields, and relationships](docs/database-design.md).

## Team members

Add the three team members’ names and actual contributions before submission.

## Content moderation

Register the account through Scope, then run `npm run make-admin -- account@example.com` in the `server` directory against the intended database. Sign in again and choose **Content moderation** from the profile menu to search, edit, or delete clips from any creator.

## OBS streaming feature

OBS is available in local development only. Set `ENABLE_OBS=true` in `server/.env` and `VITE_ENABLE_OBS=true` in `client/.env`, then restart both development servers. Run the Scope backend on the same machine as OBS. Put FFmpeg on your PATH, or set `FFMPEG_PATH` in `server/.env` to the full path to `ffmpeg.exe`. Scope uses that installation for OBS, clip transcoding, and clip editing, with `ffprobe.exe` from the same folder. Restart the backend after switching installations. The backend listens for OBS on `rtmp://localhost:1935/live` and serves HLS through the normal Scope API host.
1. On Scope's Live page, choose **OBS Studio** and select **Get OBS stream key**. Create a new key if you previously used Agora Media Gateway.
2. In OBS, open **Settings → Stream**, select **Custom**, and paste the server and stream key from Scope. Leave **Use authentication** unchecked.
3. Use H.264 video, AAC audio, and a two-second keyframe interval.
4. Select **Start Streaming** in OBS, give the HLS playlist a few seconds to build, then select **Go live** in Scope. **End stream** removes the broadcast, revokes its key, and closes its OBS connection.
