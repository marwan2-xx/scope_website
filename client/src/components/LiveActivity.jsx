import { useEffect, useState } from 'react';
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
  const path = `/streams/${streamId}`;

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
    <section>
      <h2>Live chat</h2>
      {(loadError || sendError) && <p role="alert">{sendError || loadError}</p>}
      <div role="group" aria-label="Live reactions">
        {REACTIONS.map(({ type, label }) => (
          <button key={type} className="btn btn-ghost" disabled={pending}
            onClick={() => send('reactions', { type })}>
            {label} {activity.reactionCounts[type] ?? 0}
          </button>
        ))}
      </div>
      {activity.comments.length > 0 && (
        <ul aria-label="Recent live comments">
          {activity.comments.map((comment) => (
            <li key={comment._id}><strong>{comment.author?.username || 'Deleted user'}</strong> {comment.text}</li>
          ))}
        </ul>
      )}
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !pending) void send('comments', { text: text.trim() });
      }}>
        <label>
          Comment
          <input value={text} onChange={(event) => setText(event.target.value)}
            maxLength={500} required disabled={pending} />
        </label>
        <button className="btn btn-primary" disabled={pending || !text.trim()}>Send</button>
      </form>
    </section>
  );
}
