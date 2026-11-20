import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const REACTIONS = [
  { type: 'like', label: '👍 Like' },
  { type: 'love', label: '❤️ Love' },
  { type: 'fire', label: '🔥 Fire' },
  { type: 'laugh', label: '😂 Laugh' },
];

export default function LiveActivity({ streamId }) {
  const [activity, setActivity] = useState({ comments: [], reactionCounts: {} });
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const messages = useRef(null);
  const followLatest = useRef(true);
  const latestId = activity.comments.at(-1)?._id;
  const path = `/streams/${streamId}`;

  useLayoutEffect(() => {
    if (followLatest.current) messages.current.scrollTop = messages.current.scrollHeight;
  }, [latestId]);

  useEffect(() => {
    let stopped = false;
    let timer;
    async function refresh() {
      try {
        const next = await api.get(`${path}/activity`);
        if (stopped) return;
        setActivity(next);
        setLoadError('');
      } catch (err) {
        if (!stopped) setLoadError(err.message);
      } finally {
        if (!stopped) timer = setTimeout(refresh, 2000);
      }
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [path]);

  async function send(kind, body) {
    setPending(true);
    setSendError('');
    try {
      await api.post(`${path}/${kind}`, body);
      if (kind === 'comments') setText('');
    } catch (err) {
      setSendError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="live-chat" aria-label="Live chat">
      <h2>Live chat</h2>
      {(loadError || sendError) && <p role="alert">{sendError || loadError}</p>}
      <div className="live-chat-reactions" role="group" aria-label="Live reactions">
        {REACTIONS.map(({ type, label }) => (
          <button key={type} className="btn btn-sm btn-ghost" disabled={pending}
            onClick={() => send('reactions', { type })}>
            {label} {activity.reactionCounts[type] ?? 0}
          </button>
        ))}
      </div>
      <div className="live-chat-messages" ref={messages} role="log" aria-label="Chat messages" tabIndex={0}
        onScroll={({ currentTarget }) => {
          followLatest.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 24;
        }}>
        {activity.comments.length === 0 && <p className="muted small">No messages yet.</p>}
        <ul>
          {activity.comments.map((comment) => (
            <li key={comment._id}><strong>{comment.author?.username || 'Deleted user'}</strong> {comment.text}</li>
          ))}
        </ul>
      </div>
      <form className="live-chat-compose" onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !pending) void send('comments', { text: text.trim() });
      }}>
        <input aria-label="Chat message" placeholder="Send a message" value={text} onChange={(event) => setText(event.target.value)}
          maxLength={500} required disabled={pending} />
        <button className="btn btn-primary" disabled={pending || !text.trim()}>Send</button>
      </form>
    </section>
  );
}
