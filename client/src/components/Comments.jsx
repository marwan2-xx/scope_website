import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Loading, ErrorBox } from './States.jsx';
import { CreatorName } from './Creator.jsx';

export default function Comments({ clipId }) {
  const { user } = useAuth();
  const toast = useToast();
  const [comments, setComments] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const d = await api.get(`/clips/${clipId}/comments?limit=100`);
      setComments(d.comments); setTotal(d.total);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [clipId]);

  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setPosting(true);
    try {
      const d = await api.post(`/clips/${clipId}/comments`, { text });
      setComments([d.comment, ...comments]); setTotal(total + 1); setText('');
      toast.success('Comment posted');
    } catch (err) { toast.error(err.message); }
    finally { setPosting(false); }
  };

  const save = async (id) => {
    try {
      const d = await api.patch(`/comments/${id}`, { text: editText });
      setComments(comments.map((c) => (c._id === id ? d.comment : c)));
      setEditingId(null);
      toast.success('Comment updated');
    } catch (err) { toast.error(err.message); }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await api.del(`/comments/${id}`);
      setComments(comments.filter((c) => c._id !== id)); setTotal(total - 1);
      toast.success('Comment deleted');
    } catch (err) { toast.error(err.message); }
  };

  return (
    <section className="comments">
      <h2>{total} {total === 1 ? 'comment' : 'comments'}</h2>

      {user ? (
        <form onSubmit={add} className="comment-form">
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Add a comment" maxLength={500} required />
          <button className="btn btn-primary" disabled={posting || !text.trim()}>{posting ? 'Posting…' : 'Post comment'}</button>
        </form>
      ) : (
        <p className="muted"><Link to="/login">Log in</Link> to join the conversation.</p>
      )}

      {loading && <Loading label="Loading comments…" />}
      {error && <ErrorBox message={error} onRetry={load} />}
      {!loading && !error && comments.length === 0 && <p className="muted">No comments yet. Be the first.</p>}

      <ul className="comment-list">
        {comments.map((c) => {
          const mine = user && c.author?._id === user.id;
          const canDelete = mine || user?.role === 'admin';
          return (
            <li key={c._id} className="comment">
              <div className="avatar">{c.author?.username?.[0]?.toUpperCase() || '?'}</div>
              <div className="comment-main">
                <p className="small"><strong>{c.author?.username ? <CreatorName creator={c.author} /> : 'Deleted user'}</strong>{' '}
                  <span className="muted">{timeAgo(c.createdAt)}{c.updatedAt !== c.createdAt && ' (edited)'}</span></p>
                {editingId === c._id ? (
                  <>
                    <textarea rows={2} value={editText} onChange={(e) => setEditText(e.target.value)} maxLength={500} />
                    <div className="row">
                      <button className="btn btn-primary btn-sm" onClick={() => save(c._id)}>Save changes</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <p className="comment-text">{c.text}</p>
                )}
                {editingId !== c._id && (mine || canDelete) && (
                  <div className="row">
                    {mine && <button className="link-btn" onClick={() => { setEditingId(c._id); setEditText(c.text); }}>Edit</button>}
                    {canDelete && <button className="link-btn danger" onClick={() => remove(c._id)}>Delete</button>}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
