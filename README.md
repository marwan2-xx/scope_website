# scope_website

## OBS streaming

Run the Scope backend on the same machine as OBS. Install FFmpeg and put it on your PATH, or set `FFMPEG_PATH` in `server/.env` to the executable. The backend listens for OBS on `rtmp://localhost:1935/live` and serves HLS through the normal Scope API host. The camera and microphone option uses `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` for Agora RTC.

1. On Scope's Live page, choose **OBS Studio** and select **Get OBS stream key**. Create a new key if you previously used Agora Media Gateway.
2. In OBS, open **Settings → Stream**, select **Custom**, and paste the server and stream key from Scope. Leave **Use authentication** unchecked.
3. Use H.264 video, AAC audio, and a two-second keyframe interval.
4. Select **Start Streaming** in OBS, give the HLS playlist a few seconds to build, then select **Go live** in Scope. **End stream** removes the broadcast, revokes its key, and closes its OBS connection.
