# scope_website

## Content moderation

Register the account through Scope, then run `npm run make-admin -- account@example.com` in the `server` directory against the intended database. Sign in again and choose **Content moderation** from the profile menu to search, edit, or delete clips from any creator.

## OBS streaming feature

Run the Scope backend on the same machine as OBS. Put FFmpeg on your PATH, or set `FFMPEG_PATH` in `server/.env` to the full path to `ffmpeg.exe`. Scope uses that installation for OBS, clip transcoding, and clip editing, with `ffprobe.exe` from the same folder. Restart the backend after switching installations. The backend listens for OBS on `rtmp://localhost:1935/live` and serves HLS through the normal Scope API host.
1. On Scope's Live page, choose **OBS Studio** and select **Get OBS stream key**. Create a new key if you previously used Agora Media Gateway.
2. In OBS, open **Settings → Stream**, select **Custom**, and paste the server and stream key from Scope. Leave **Use authentication** unchecked.
3. Use H.264 video, AAC audio, and a two-second keyframe interval.
4. Select **Start Streaming** in OBS, give the HLS playlist a few seconds to build, then select **Go live** in Scope. **End stream** removes the broadcast, revokes its key, and closes its OBS connection.
