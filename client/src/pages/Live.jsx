import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { api, fileUrl } from '../api.js';
import LiveActivity from '../components/LiveActivity.jsx';
import { useParams } from 'react-router-dom';

const obsEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_OBS === 'true';

async function closeSession(session, onBroadcastChange) {
  session.stopPlayback?.();
  for (const track of session.tracks) track.close();
  await Promise.allSettled([
    session.client?.leave(),
    session.host && session.source !== 'obs' && session.streamId
      ? api.post(`/streams/${session.streamId}/end`).then(onBroadcastChange)
      : undefined,
  ]);
}

export default function Live({ onBroadcastChange }) {
  const { streamId } = useParams();
  return <LiveRoom key={streamId || 'browse'} streamId={streamId} onBroadcastChange={onBroadcastChange} />;
}

function LiveRoom({ streamId, onBroadcastChange }) {
  const active = useRef(null);
  const video = useRef(null);
  const [streams, setStreams] = useState([]);
  const [ownObsStreams, setOwnObsStreams] = useState([]);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('idle');
  const [error, setError] = useState('');
  const [remoteAudio, setRemoteAudio] = useState(null);
  const [source, setSource] = useState('camera');
  const [obs, setObs] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState('');
  const [preview, setPreview] = useState('waiting');

  async function refresh() {
    await Promise.all([
      api.get('/streams').then((data) => setStreams(data.streams)),
      obsEnabled && api.get('/streams/mine/obs').then((data) => setOwnObsStreams(data.streams)),
    ]).catch((err) => setError(err.message));
  }

  function manageObsStream(stream) {
    if (active.current) return;
    const session = { host: true, source: 'obs', streamId: stream._id, client: null, tracks: [] };
    active.current = session;
    setError('');
    setObs(stream.obs);
    if (stream.status === 'live') {
      setMode('obs-live');
      session.ready = connectObsPreview(session);
    } else {
      setMode(stream.status === 'created' ? 'obs-ready' : 'obs-end-error');
      session.ready = Promise.resolve();
    }
  }

  useEffect(() => {
    let mounted = true;
    refresh();
    if (streamId) {
      setMode('connecting');
      api.get(`/streams/${encodeURIComponent(streamId)}`)
        .then(({ stream }) => {
          if (mounted) join(false, stream._id, obsEnabled ? stream.source : 'camera');
        })
        .catch((err) => {
          if (!mounted) return;
          setError(err.message);
          setMode('idle');
        });
    }
    return () => {
      mounted = false;
      const session = active.current;
      active.current = null;
      if (session) void session.ready.finally(() => closeSession(session, onBroadcastChange));
    };
  }, []);

  async function connect(session, streamTitle) {
    if (session.host && session.source === 'obs') {
      const { stream, obs: credentials } = await api.post('/streams', { title: streamTitle, source: 'obs' });
      session.streamId = stream._id;
      if (active.current === session) {
        setObs(credentials);
        setMode('obs-ready');
      }
      return;
    }
    if (session.host) {
      const { stream } = await api.post('/streams', { title: streamTitle });
      session.streamId = stream._id;
    }
    if (session.source === 'obs') {
      await connectObsPlayback(session);
      if (active.current === session) setMode('viewer');
    } else {
      await connectRtc(session);
    }
  }

  async function connectRtc(session) {
    const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
    if (active.current !== session) return;
    const publisher = session.host;
    const client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8' });
    session.client = client;
    const role = publisher ? 'publisher' : 'subscriber';
    const getToken = () => api.get(`/streams/${session.streamId}/token?role=${role}`);
    const { appId, channelName, token } = await getToken();
    if (active.current !== session) return;

    client.on('token-privilege-will-expire', async () => {
      try {
        const renewed = await getToken();
        if (active.current === session) await client.renewToken(renewed.token);
      } catch (err) {
        if (active.current === session) setError(err.message);
      }
    });
    if (!publisher) {
      client.on('user-published', async (user, mediaType) => {
        try {
          await client.subscribe(user, mediaType);
          if (active.current !== session) return;
          if (mediaType === 'video' && video.current && user.videoTrack) {
            user.videoTrack.play(video.current);
          }
          if (mediaType === 'audio') setRemoteAudio(user.audioTrack ?? null);
        } catch (err) {
          if (active.current === session) setError(err.message);
        }
      });
      client.on('user-left', () => {
        if (active.current === session) void disconnect();
      });
    }
    await client.setClientRole(publisher ? 'host' : 'audience');
    await client.join(appId, channelName, token, null);
    if (active.current !== session) return;

    if (publisher) {
      session.tracks = await AgoraRTC.createMicrophoneAndCameraTracks();
      if (active.current !== session) return;
      await client.publish(session.tracks);
      if (active.current !== session) return;
      session.tracks[1].play(video.current);
      await api.post(`/streams/${session.streamId}/start`);
      onBroadcastChange();
    }
    if (active.current === session) setMode(session.host ? 'host' : 'viewer');
  }

  async function connectObsPlayback(session) {
    const { url } = await api.get(`/streams/${session.streamId}/playback`);
    if (active.current !== session) return;
    session.stopPlayback?.();

    const media = document.createElement('video');
    media.autoplay = true;
    media.muted = true;
    media.playsInline = true;
    let hls;
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      hls?.destroy();
      media.pause();
      media.removeAttribute('src');
      media.load();
      media.remove();
    };
    const unavailable = () => {
      if (stopped || active.current !== session || session.ending) return;
      stop();
      if (session.host) {
        setError('OBS playback stopped. Check OBS and retry the preview.');
        setPreview('failed');
      } else {
        void disconnect();
      }
    };

    if (Hls.isSupported()) {
      hls = new Hls();
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) unavailable();
      });
    } else if (!media.canPlayType('application/vnd.apple.mpegurl')) {
      throw new Error('This browser does not support live HLS playback.');
    }

    session.stopPlayback = stop;
    media.addEventListener('error', unavailable);
    media.addEventListener('ended', unavailable);
    media.addEventListener('playing', () => {
      if (stopped || active.current !== session) return;
      if (session.host) setPreview('playing');
    });
    video.current.appendChild(media);
    if (hls) {
      hls.attachMedia(media);
      hls.loadSource(fileUrl(url));
    } else {
      media.src = fileUrl(url);
    }
    if (!session.host) {
      setRemoteAudio({ play: () => {
        media.muted = false;
        void media.play().catch(() => {});
      } });
    }
  }

  function join(host, streamId, streamSource) {
    if (active.current) return;
    setError('');
    setMode('connecting');
    const session = { host, streamId, source: streamSource, client: null, tracks: [] };
    active.current = session;
    session.ready = connect(session, title.trim()).catch(async (err) => {
      if (active.current !== session) return;
      setError(err.message);
      await closeSession(session, onBroadcastChange);
      if (active.current === session) {
        active.current = null;
        setMode('idle');
      }
    });
  }

  async function startObs() {
    const session = active.current;
    setError('');
    setMode('obs-starting');
    session.ready = api.post(`/streams/${session.streamId}/start`).then(() => {
      onBroadcastChange();
      if (active.current !== session) return;
      setMode('obs-live');
      return connectObsPreview(session);
    }).catch((err) => {
      if (active.current !== session) return;
      setError(err.message);
      setMode('obs-ready');
    });
    await session.ready;
  }

  async function connectObsPreview(session) {
    setPreview('waiting');
    try {
      await connectObsPlayback(session);
    } catch (err) {
      session.stopPlayback?.();
      if (active.current === session) {
        setError(err.message);
        setPreview('failed');
      }
    }
  }

  async function copyObs(label, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setError('Clipboard unavailable. Select the field and copy it manually.');
    }
  }

  async function disconnect() {
    const session = active.current;
    if (!session || session.ending) return;
    session.ending = true;
    const obsHost = session.host && session.source === 'obs';
    if (!obsHost) active.current = null;
    setMode('disconnecting');
    setRemoteAudio(null);
    await session.ready;
    try {
      if (obsHost) {
        await api.post(`/streams/${session.streamId}/end`);
        onBroadcastChange();
        session.stopPlayback?.();
      } else await closeSession(session, onBroadcastChange);
    } catch (err) {
      session.ending = false;
      setError(err.message);
      setMode('obs-end-error');
      return;
    }
    active.current = null;
    setObs(null);
    setShowKey(false);
    setCopied('');
    setError('');
    setMode('idle');
    void refresh();
  }

  const showChat = ['host', 'viewer', 'obs-live'].includes(mode);

  return (
    <section>
      <h1>Live</h1>
      {error && <p role="alert">{error}</p>}
      {mode === 'idle' ? (
        <>
          {obsEnabled && ownObsStreams.length > 0 && (
            <>
              <h2>Your OBS broadcasts</h2>
              <ul>
                {ownObsStreams.map((stream) => (
                  <li key={stream._id}>
                    <button className="btn btn-ghost" onClick={() => manageObsStream(stream)}>
                      Manage {stream.title}
                    </button>
                    {stream.status === 'live' && <span> Live</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <form className="form" onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) join(true, undefined, obsEnabled ? source : 'camera');
          }}>
            <label htmlFor="stream-title">Stream title</label>
            <input id="stream-title" required maxLength={100} value={title}
              onChange={(event) => setTitle(event.target.value)} />
            {obsEnabled && (
              <>
                <label htmlFor="stream-source">Broadcast source</label>
                <select id="stream-source" value={source} onChange={(event) => setSource(event.target.value)}>
                  <option value="camera">Camera and microphone</option>
                  <option value="obs">OBS Studio</option>
                </select>
              </>
            )}
            <button className="btn btn-primary" disabled={!title.trim()}>
              {source === 'obs' ? 'Get OBS stream key' : 'Go live'}
            </button>
          </form>
          <h2>Watch live</h2>
          <button className="btn btn-ghost" onClick={refresh}>Refresh streams</button>
          {streams.length === 0 && <p>No broadcasts are live.</p>}
          <ul>
            {streams.map((stream) => (
              <li key={stream._id}>
                <button className="btn btn-ghost" onClick={() => join(false, stream._id, obsEnabled ? stream.source : 'camera')}>
                  Watch {stream.title}
                </button>
                {stream.streamerId?.username && <span> by {stream.streamerId.username}</span>}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className={showChat ? 'live-layout' : undefined}>
          {obs ? (
            <div className="form">
              <div className="live-obs-controls row">
                {mode === 'obs-live' && <span role="status">Live on Scope</span>}
                {(mode === 'obs-ready' || mode === 'obs-starting') && (
                  <button className="btn btn-primary" disabled={mode === 'obs-starting'} onClick={startObs}>
                    {mode === 'obs-starting' ? 'Checking OBS connection…' : 'Go live'}
                  </button>
                )}
                <button className="btn btn-danger" disabled={mode === 'disconnecting' || mode === 'obs-starting'} onClick={disconnect}>
                  {mode === 'disconnecting' ? 'Ending stream…' : mode === 'obs-end-error' ? 'Retry ending stream' : 'End stream'}
                </button>
              </div>
              <div hidden={mode !== 'obs-live'}>
                <div ref={video} className="player live-player" role="region" aria-label="OBS preview" />
                {preview === 'waiting' && <p role="status">Waiting for OBS video…</p>}
                {preview === 'failed' && (
                  <button className="btn btn-ghost" onClick={() => {
                    const session = active.current;
                    setError('');
                    session.ready = connectObsPreview(session);
                  }}>Retry preview</button>
                )}
              </div>
              <details className="live-obs-settings" open={mode === 'obs-ready' || mode === 'obs-starting'}>
                <summary>OBS connection settings</summary>
                <div className="form">
                  <p>In OBS, open Settings → Stream, choose Custom, and paste these values. Then click Start Streaming in OBS.</p>
                  <label htmlFor="obs-server">Server</label>
                  <input id="obs-server" readOnly value={obs.server} />
                  <div className="row">
                    <button className="btn btn-sm btn-ghost" onClick={() => copyObs('Server', obs.server)}>Copy server</button>
                  </div>
                  <label htmlFor="obs-key">Stream key</label>
                  <input id="obs-key" type={showKey ? 'text' : 'password'} readOnly value={obs.streamKey} />
                  <div className="row">
                    <button className="btn btn-sm btn-ghost" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide key' : 'Show key'}</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => copyObs('Stream key', obs.streamKey)}>Copy stream key</button>
                  </div>
                  {copied && <p role="status">{copied} copied.</p>}
                </div>
              </details>
            </div>
          ) : (
            <div>
              <div ref={video} className="player live-player" />
              {mode === 'connecting' && <p role="status">
                {active.current?.host && active.current.source === 'obs' ? 'Creating OBS stream key…' : 'Connecting to stream…'}
              </p>}
              {mode === 'disconnecting' && <p role="status">Disconnecting…</p>}
              {mode === 'viewer' && remoteAudio && (
                <button className="btn btn-ghost" onClick={() => remoteAudio.play()}>
                  Enable audio
                </button>
              )}
              {(mode === 'host' || mode === 'viewer') && (
                <>
                  <button className="btn btn-primary" onClick={disconnect}>
                    {mode === 'host' ? 'End stream' : 'Leave stream'}
                  </button>
                </>
              )}
            </div>
          )}
          {showChat && (
            <LiveActivity key={active.current.streamId} streamId={active.current.streamId} />
          )}
        </div>
      )}
    </section>
  );
}
