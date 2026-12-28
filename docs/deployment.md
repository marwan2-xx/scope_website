# Deploy Scope for NETW708

Use MongoDB Atlas for the database, Render for the API and Redis, Vercel for the React site, and a private Cloudflare R2 Standard bucket for uploads. The course guide uses the branch named `main`. To deploy this branch directly, select `deployment` in Render and as the Vercel production branch. To follow the guide's branch setting literally, merge the verified deployment changes into `main` first.

## MongoDB Atlas and the existing media

1. Create or select a free Atlas cluster. Create a database user for Scope and allow the Render service's outbound network ranges in the Atlas IP access list. Use `scope` in the driver's connection string.
2. To keep existing clips, import the corresponding database along with the files. A fresh Atlas database has no records pointing to the migrated media. For example, with MongoDB Database Tools installed, run `mongodump --uri "mongodb://localhost:27017/scope" --archive=scope.archive --gzip`. Restore with `mongorestore --uri "$env:SCOPE_ATLAS_URI" --archive=scope.archive --gzip --nsInclude "scope.*"` in PowerShell. Use an empty destination database for this migration, keep the archive outside Git, and allow the migration machine's IP in Atlas while you restore.
3. In the Cloudflare dashboard, open **R2 Object Storage → Manage API Tokens**. Create an account token with **Object Read & Write**, scoped to the Scope bucket. In the bucket settings, confirm **Standard** storage and keep public access disabled. Save the S3 endpoint, Access Key ID, and Secret Access Key in ignored `server/.env` and in Render using the R2 variables below.
4. Stop local writes while taking the database backup and uploading media so the records match the files. After restoring the database to Atlas, run `npm --prefix server ci` and `npm --prefix server run migrate-uploads` from the repo root. For this command, set `MONGO_URI` to the same Atlas database Render will use so upload reservations and runtime requests count against the same limits. The command copies `server/uploads/raw`, `server/uploads/media`, and `server/uploads/avatars`, preserving every stored path. Keep the local copy until you verify playback on the live site.

[Atlas connection setup](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) · [Cloudflare R2 API tokens](https://developers.cloudflare.com/r2/api/tokens/)

Cloudflare includes 10 GB-month of Standard storage, 1 million Class A requests, and 10 million Class B requests per month. Scope uses lower limits of 9 GB of reserved storage bytes, 325,000 Class A requests, and 3.25 million Class B requests per UTC calendar month. The storage counter includes existing bucket contents when first initialized and keeps reservations after deletion or failed uploads. The migration checks hashes before uploading, so an interrupted run can resume without re-uploading identical files it already copied. Use the same Atlas database and private bucket for all Scope processes and preserve the `r2budgets` collection. Usage by other tools and buckets can still affect the account-wide bill. Cloudflare budget alerts send notifications and do not stop usage.

[R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Cloudflare budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/)

## Render

Create a Free Render Web Service. For Redis without a credit card, create an Upstash Redis database on the Free plan and copy its TLS connection URL from **Connect → TCP**. Alternatively, use a Render Key Value instance in the same region as the API. Use the GitHub repository, root directory `server`, Docker runtime, Dockerfile path `./Dockerfile`, and health check path `/api/health`. The Dockerfile installs FFmpeg and FFprobe. The server uses Render's injected `PORT`.

| Environment variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGO_URI` | Atlas URI for the Scope database |
| `JWT_SECRET` | A private random secret |
| `CLIENT_URL` | Final Vercel production origin, without a trailing slash |
| `REDIS_URL` | Upstash TCP URL starting with `rediss://` |
| `REDIS_HOST`, `REDIS_PORT` | Host and port from Render Key Value when `REDIS_URL` is empty |
| `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` | Agora credentials for camera and microphone broadcasting |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` |
| `R2_BUCKET` | Private Standard bucket name |
| `R2_ENDPOINT` | Bucket’s S3 endpoint, usually `https://<account-id>.r2.cloudflarestorage.com`, without the bucket suffix |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Bucket-scoped R2 S3 credentials |

Verify the Render URL at `/api/health`. Media delivery passes through the API from the private bucket, so the bucket stays private and HLS playlist and segment URLs keep working. FFmpeg uses local temporary space while processing. Free Render instances have memory and traffic limits, so test with a short clip before trying large uploads or running a public demo.

## Vercel

Import the same repository. Set the root directory to `client`, the framework preset to Vite, the install command to `npm ci`, the build command to `npm run build`, and the output directory to `dist`. Set the production variable `VITE_API_URL` to the Render origin without a trailing slash or an `/api` suffix. Set `CLIENT_URL` on Render to the exact Vercel production origin after Vercel assigns it.

## Direct playback from Cloudflare

1. Create a Worker on the Free plan in **Workers & Pages**. In the Worker's dashboard editor, replace the starter code with [media-worker.mjs](../cloudflare/media-worker.mjs) and deploy it.
2. Under **Bindings**, add an R2 bucket binding named `MEDIA_BUCKET` pointing to the existing private Scope bucket. Under **Settings → Variables and Secrets**, add a plain text variable called `APP_ORIGIN` with the exact Vercel production origin. Keep the bucket private. The binding supplies storage access without S3 credentials in the Worker.
3. Confirm the Worker can load a published clip's `hlsMasterPlaylist` path and that an `/uploads/raw/` URL returns 404. On Render, set `R2_DIRECT_PLAYBACK=true` and deploy the updated backend. This lowers the API's Class B limit to 2.2 million requests per UTC month to leave room for Worker traffic. Use the same setting for any migration against this bucket.
4. In Vercel, add a production variable named `VITE_MEDIA_URL` with the Worker's HTTPS origin and redeploy the updated frontend. Keep `VITE_API_URL` pointed to Render. Test thumbnails, playback, and seeking. In browser DevTools, check that requests for `.m3u8`, `.ts`, and thumbnail JPEGs go to the Worker.

The Worker performs at most one R2 read per request. The Free Workers account limits requests to 100,000 per day. The combined quota allowance assumes this Worker and the budgeted Scope API are the only clients using the R2 account's storage and operation allowances. Raw editor MP4 requests still go through Render.

[Cloudflare R2 bindings](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

Check a migrated clip, refresh its direct link, upload and publish a new short MP4, and try adding, switching, and clearing a reaction. Start a camera and microphone broadcast and view it from another account. Confirm the production Live page offers camera and microphone only. After a redeploy, replay the new clip to verify persistence.

Submit the Vercel URL, project name, full names and IDs of the team, and a two- or three-sentence description through the form in the course PDF. The guide lists January 2, 2027 as the deadline.
