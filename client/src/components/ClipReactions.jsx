import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const reactions = [
  ['like', 'Like', '👍'],
  ['love', 'Love', '❤️'],
  ['fire', 'Fire', '🔥'],
  ['laugh', 'Laugh', '😂'],
];

export default function ClipReactions({ clipId, returnTo }) {
  const { user } = useAuth();
  const toast = useToast();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const endpoint = `/clips/${clipId}/reactions`;

  useEffect(() => {
    let current = true;
    setSummary(null);
    setError('');
    api.get(endpoint)
      .then((data) => { if (current) setSummary(data); })
      .catch((err) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [endpoint, user?.id]);

  async function react(type) {
    setSaving(true);
    try {
      setSummary(await api.patch(endpoint, { type: summary.reaction === type ? null : type }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="row" role="group" aria-label="Clip reactions">
      {error && <span role="status">{error}</span>}
      {reactions.map(([type, label, emoji]) => {
        const pressed = summary?.reaction === type;
        const count = summary ? summary.reactionCounts[type] ?? 0 : null;
        const text = count === null ? emoji : `${emoji} ${count}`;
        const accessibleLabel = count === null ? label : `${label}, ${count}`;
        return user ? (
          <button key={type} type="button" className={`btn btn-sm ${pressed ? 'btn-primary' : 'btn-ghost'}`}
            aria-label={accessibleLabel} aria-pressed={pressed} disabled={!summary || saving} onClick={() => react(type)}>
            {text}
          </button>
        ) : (
          <Link key={type} to="/login" state={{ from: returnTo }} className="btn btn-ghost btn-sm"
            aria-label={accessibleLabel}>{text}</Link>
        );
      })}
    </div>
  );
}
