# scope_website

## OBS streaming

Enable [Agora Media Gateway](https://docs.agora.io/en/realtime-media/rtmp-gateway/quickstart) for the RTC project used by Scope. In `server/.env`, set `AGORA_CUSTOMER_ID` and `AGORA_CUSTOMER_SECRET` to the Agora REST API credentials and set `AGORA_INGRESS_REGION` to the OBS ingest region (`na`, `eu`, `ap`, or `cn`). Restart the backend after updating the environment.

1. On Scope's Live page, choose **OBS Studio** and select **Get OBS stream key**.
2. In OBS, open **Settings → Stream**, select **Custom**, and paste the server and stream key from Scope. Leave **Use authentication** unchecked.
3. Use H.264 video and AAC audio. For web playback, Agora recommends the baseline video profile and a two-second keyframe interval.
4. Select **Start Streaming** in OBS, then **Go live** in Scope. Use **End stream** in Scope to remove the broadcast and revoke its key, and stop streaming in OBS.
