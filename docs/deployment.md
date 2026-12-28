# Deploy Scope for NETW708

Use MongoDB Atlas for the database, Render for the API and Redis, Vercel for the React site, and a private Oracle Cloud Infrastructure Object Storage bucket for uploads. The course guide uses the branch named `main`. To deploy this branch directly, select `deployment` in Render and as the Vercel production branch. To follow the guide's branch setting literally, merge the verified deployment changes into `main` first.

## MongoDB Atlas and the existing media

1. Create or select a free Atlas cluster. Create a database user for Scope and allow the Render service's outbound network ranges in the Atlas IP access list. Use `scope` in the driver's connection string.
2. To keep existing clips, import the corresponding database along with the files. A fresh Atlas database has no records pointing to the migrated media. For example, with MongoDB Database Tools installed, run `mongodump --uri "mongodb://localhost:27017/scope" --archive=scope.archive --gzip`. Restore with `mongorestore --uri "$env:SCOPE_ATLAS_URI" --archive=scope.archive --gzip --nsInclude "scope.*"` in PowerShell. Use an empty destination database for this migration, keep the archive outside Git, and allow the migration machine's IP in Atlas while you restore.
3. In OCI, create a private Standard Object Storage bucket. Create a Customer Secret Key for an OCI user authorized to list, read, write, and delete objects in that bucket. Set the five OCI variables below in the local ignored `server/.env` and in Render. Use the bucket's region and the path-style S3 compatibility endpoint shown by Oracle. The endpoint includes the namespace and region, with no bucket suffix.
4. Stop local writes while taking the database backup and uploading media so the records match the files. From the repo root, run `npm --prefix server ci` and `npm --prefix server run migrate-uploads`. The command copies full videos from `server/uploads/raw`, HLS playlists and segments from `server/uploads/media`, and profile pictures from `server/uploads/avatars`. It preserves the stored paths and can be rerun against the same bucket. Keep the local copy until you verify playback on the live site.

[Atlas connection setup](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) · [Oracle S3 compatibility and Customer Secret Keys](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi.htm)

## Render

Create a Free Render Key Value instance and a Free Web Service in the same region. Use the GitHub repository, root directory `server`, Docker runtime, Dockerfile path `./Dockerfile`, and health check path `/api/health`. The Dockerfile installs FFmpeg and FFprobe. The server uses Render's injected `PORT`.

| Environment variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGO_URI` | Atlas URI for the Scope database |
| `JWT_SECRET` | A private random secret |
| `CLIENT_URL` | Final Vercel production origin, without a trailing slash |
| `REDIS_HOST`, `REDIS_PORT` | Host and port from the same-region Key Value internal URL |
| `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` | Agora credentials for camera and microphone broadcasting |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` |
| `OCI_BUCKET` | Private bucket name |
| `OCI_ENDPOINT` | Path-style S3 compatibility endpoint from OCI |
| `OCI_REGION` | Region identifier, such as `us-ashburn-1` |
| `OCI_ACCESS_KEY`, `OCI_SECRET_KEY` | Customer Secret Key pair |

Verify the Render URL at `/api/health`. Media delivery passes through the API from the private bucket, so the bucket stays private and HLS playlist and segment URLs keep working. FFmpeg uses local temporary space while processing. Free Render instances have memory and traffic limits, so test with a short clip before trying large uploads or running a public demo.

## Vercel

Import the same repository. Set the root directory to `client`, the framework preset to Vite, the install command to `npm ci`, the build command to `npm run build`, and the output directory to `dist`. Set the production variable `VITE_API_URL` to the Render origin without a trailing slash or an `/api` suffix. Set `CLIENT_URL` on Render to the exact Vercel production origin after Vercel assigns it.

Check a migrated clip, refresh its direct link, upload and publish a new short MP4, and try adding, switching, and clearing a reaction. Start a camera and microphone broadcast and view it from another account. Confirm the production Live page offers camera and microphone only. After a redeploy, replay the new clip to verify persistence.

Submit the Vercel URL, project name, full names and IDs of the team, and a two- or three-sentence description through the form in the course PDF. The guide lists January 2, 2027 as the deadline.
