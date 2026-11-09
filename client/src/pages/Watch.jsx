import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import VideoPlayer from '../components/VideoPlayer.jsx';
import Comments from '../components/Comments.jsx';
import { Loading, ErrorBox } from '../components/States.jsx';

export default function Watch() {
  const { id } = useParams();
  const [clip, setClip] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setClip(null); setError('');
    // Note: this GET counts a view on the server. A StrictMode double-run in dev may count twice.
    api.get(`/clips/${id}`)
      .then((d) => !cancelled && setClip(d.clip))
      .catch((e) => !cancelled && setError(e.status === 404 ? 'This clip does not exist or was deleted.' : e.message));
    return () => { cancelled = true; };
  }, [id]);

  if (error) return <ErrorBox message={error} />;
  if (!clip) return <Loading />;

  return (
    <div className="watch">
      <VideoPlayer clip={clip} />
      <h1 className="watch-title">{clip.title}</h1>
      <p className="muted">
        {clip.uploader?.username} · {clip.views} {clip.views === 1 ? 'view' : 'views'} · {timeAgo(clip.createdAt)}
        {clip.game && <> · <Link to="/" className="tag-inline">{clip.game}</Link></>}
      </p>
      {clip.description && <p className="description">{clip.description}</p>}
      <Comments clipId={clip._id} />
    </div>
  );
}