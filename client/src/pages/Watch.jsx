import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import VideoPlayer from '../components/VideoPlayer.jsx';
import ClipReactions from '../components/ClipReactions.jsx';
import Comments from '../components/Comments.jsx';
import { CreatorTile } from '../components/Creator.jsx';
import { gameTagLink } from '../components/GameField.jsx';
import { Loading, ErrorBox } from '../components/States.jsx';

export default function Watch() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [clip, setClip] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setClip(null); setError('');
    api.get(`/clips/${id}`)
      .then((d) => !cancelled && setClip(d.clip))
      .catch((e) => !cancelled && setError(e.status === 404 ? 'This clip does not exist or was deleted.' : e.message));
    return () => { cancelled = true; };
  }, [id]);

  if (error) return <ErrorBox message={error} />;
  if (!clip || clip._id !== id) return <Loading />;

  const goBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  };

  const recordView = () => {
    api.post(`/clips/${id}/views`)
      .then(({ views }) => {
        setClip((current) => current?._id === id
          ? { ...current, views: Math.max(current.views, views) }
          : current);
      })
      .catch(() => {
        // A view-count request should not interrupt playback.
      });
  };

  return (
    <div className="watch">
      <div className="watch-back">
        <button type="button" className="btn btn-ghost watch-back-button" onClick={goBack} title="Back to previous page">
          <span className="watch-back-icon" aria-hidden="true">←</span> Back
        </button>
      </div>
      <VideoPlayer key={clip._id} clip={clip} onFirstPlayback={recordView} />
      <div className="row watch-heading">
        <h1 className="watch-title">{clip.title}</h1>
        <ClipReactions key={clip._id} clipId={clip._id} returnTo={`/clips/${clip._id}`} />
      </div>
      <div className="row">
        <CreatorTile creator={clip.uploader} />
        <p className="muted">
          {clip.views} {clip.views === 1 ? 'view' : 'views'} · {timeAgo(clip.createdAt)}
          {clip.game && <> · <Link to={gameTagLink(clip.game)} className="tag-inline">{clip.game}</Link></>}
        </p>
      </div>
      {clip.description && <p className="description">{clip.description}</p>}
      <Comments clipId={clip._id} />
    </div>
  );
}
