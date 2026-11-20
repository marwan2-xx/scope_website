import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import LiveActivity from '../components/LiveActivity.jsx';

async function closeSession(session) {
  for (const track of session.tracks) track.close();
  await Promise.allSettled([
    session.client?.leave(),
    session.host && session.streamId
      ? api.post(`/streams/${session.streamId}/end`)
      : undefined,
  ]);
}

export default function Live() {
  const active = useRef(null);
  const video = useRef(null);
  const [streams, setStreams] = useState([]);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('idle');
  const [error, setError] = useState('');
  const [remoteAudio, setRemoteAudio] = useState(null);

  async function refresh() {
    try {
      const data = await api.get('/streams');
      setStreams(data.streams);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refresh();
    return () => {
      const session = active.current;
      active.current = null;
      if (session) void session.ready.finally(() => closeSession(session));
    };
  }, []);

  async function connect(session, streamTitle) {
    const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
    const client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8' });
    session.client = client;
    if (session.host) {
      const { stream } = await api.post('/streams', { title: streamTitle });
      session.streamId = stream._id;
    }
    const role = session.host ? 'publisher' : 'subscriber';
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
    if (!session.host) {
      client.on('user-published', async (user, mediaType) => {
        try {
          await client.subscribe(user, mediaType);
          if (active.current !== session) return;
          if (mediaType === 'video' && video.current) user.videoTrack?.play(video.current);
          if (mediaType === 'audio') setRemoteAudio(user.audioTrack ?? null);
        } catch (err) {
          if (active.current === session) setError(err.message);
        }
      });
      client.on('user-left', () => {
        if (active.current === session) void disconnect();
      });
    }
    await client.setClientRole(session.host ? 'host' : 'audience');
    await client.join(appId, channelName, token, null);
    if (active.current !== session) return;

    if (session.host) {
      session.tracks = await AgoraRTC.createMicrophoneAndCameraTracks();
      if (active.current !== session) return;
      await client.publish(session.tracks);
      if (active.current !== session) return;
      session.tracks[1].play(video.current);
      await api.post(`/streams/${session.streamId}/start`);
    }
    if (active.current === session) setMode(session.host ? 'host' : 'viewer');
  }

  function join(host, streamId) {
    if (active.current) return;
    setError('');
    setMode('connecting');
    const session = { host, streamId, client: null, tracks: [] };
    active.current = session;
    session.ready = connect(session, title.trim()).catch(async (err) => {
      if (active.current !== session) return;
      setError(err.message);
      await closeSession(session);
      if (active.current === session) {
        active.current = null;
        setMode('idle');
      }
    });
  }

  async function disconnect() {
    const session = active.current;
    if (!session) return;
    active.current = null;
    setMode('disconnecting');
    setRemoteAudio(null);
    await session.ready;
    await closeSession(session);
    setMode('idle');
    void refresh();
  }

  return (
    <section>
      <h1>Live</h1>
      {error && <p role="alert">{error}</p>}
      {mode === 'idle' ? (
        <>
          <form className="form" onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) join(true);
          }}>
            <label htmlFor="stream-title">Stream title</label>
            <input id="stream-title" required maxLength={100} value={title}
              onChange={(event) => setTitle(event.target.value)} />
            <button className="btn btn-primary" disabled={!title.trim()}>Go live</button>
          </form>
          <h2>Watch live</h2>
          <button className="btn btn-ghost" onClick={refresh}>Refresh streams</button>
          {streams.length === 0 && <p>No broadcasts are live.</p>}
          <ul>
            {streams.map((stream) => (
              <li key={stream._id}>
                <button className="btn btn-ghost" onClick={() => join(false, stream._id)}>
                  Watch {stream.title}
                </button>
                {stream.streamerId?.username && <span> by {stream.streamerId.username}</span>}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div ref={video} className="player" style={{ aspectRatio: '16 / 9' }} />
          {mode === 'connecting' && <p role="status">Connecting to Agora…</p>}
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
              <LiveActivity key={active.current.streamId} streamId={active.current.streamId} />
            </>
          )}
        </>
      )}
    </section>
  );
}
