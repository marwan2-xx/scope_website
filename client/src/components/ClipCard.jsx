import { Link } from 'react-router-dom';
import { fileUrl, timeAgo } from '../api.js';
import { gameTagLink } from './GameField.jsx';

export default function ClipCard({ clip, children }) {
  const clipPath = `/clips/${clip._id}${clip.status === 'draft' ? '/edit' : ''}`;
  return (
    <article className="card">
      <Link to={clipPath} className="thumb">
        {/* #t=0.5 makes the browser paint a frame as the thumbnail */}
        <video src={`${fileUrl(clip.originalFile)}#t=0.5`} preload="metadata" muted playsInline />
        {clip.status !== 'ready' && <span className={`status status-${clip.status}`}>{clip.status}</span>}
      </Link>
      <div className="card-body">
        <h3 className="card-title"><Link to={clipPath}>{clip.title}</Link></h3>
        <p className="muted small">
          {clip.uploader?.username ? `${clip.uploader.username} · ` : ''}
          {clip.views} {clip.views === 1 ? 'view' : 'views'} · {timeAgo(clip.createdAt)}
          {clip.game && <> · <Link to={gameTagLink(clip.game)} className="tag-inline">{clip.game}</Link></>}
        </p>
        {children}
      </div>
    </article>
  );
}
