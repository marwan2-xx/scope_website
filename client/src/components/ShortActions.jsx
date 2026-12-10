import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { CreatorAvatar, CreatorName } from './Creator.jsx';

export default function ShortActions({ clip, onComments, commentsOpen }) {
  const { user } = useAuth();
  const toast = useToast();
  const [likes, setLikes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shareLink, setShareLink] = useState('');
  const likesPath = `/clips/${clip._id}/likes`;

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLikes(null);
    api.get(likesPath)
      .then((summary) => { if (current) setLikes(summary); })
      .catch(() => {})
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [likesPath, user?.id]);

  const toggleLike = async () => {
    setSaving(true);
    try {
      setLikes(await api.patch(likesPath, { liked: !likes?.liked }));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const share = async () => {
    const url = new URL(`/clips/${clip._id}`, window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ title: clip.title, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Clip link copied');
    } catch {
      setShareLink(url);
    }
  };

  return (
    <aside className="panel short-actions" aria-label="Creator and clip actions">
      {clip.uploader?.username && (
        <div className="short-creator">
          <CreatorAvatar creator={clip.uploader} />
          <CreatorName creator={clip.uploader} />
        </div>
      )}
      <div className="row short-action-buttons">
        {user ? (
          <button type="button" className={`btn btn-sm ${likes?.liked ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={Boolean(likes?.liked)} onClick={toggleLike} disabled={saving || loading}>
            {likes?.liked ? 'Liked' : 'Like'}{likes !== null && ` · ${likes.likes}`}
          </button>
        ) : (
          <Link to="/login" state={{ from: '/shorts' }} className="btn btn-ghost btn-sm">
            Like{likes !== null && ` · ${likes.likes}`}
          </Link>
        )}
        <button id="short-comments-toggle" type="button" className="btn btn-ghost btn-sm"
          aria-expanded={commentsOpen} aria-controls={commentsOpen ? 'shorts-comments-panel' : undefined}
          onClick={onComments}>Comments</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={share}>Share</button>
      </div>
      {shareLink && <input aria-label="Share link" readOnly value={shareLink} onFocus={(event) => event.target.select()} />}
    </aside>
  );
}
