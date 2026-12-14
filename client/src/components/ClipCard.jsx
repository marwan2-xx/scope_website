import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fileUrl, timeAgo } from '../api.js';
import { gameTagLink } from './GameField.jsx';
import { ScopeMark } from './Logo.jsx';
import { CreatorName } from './Creator.jsx';

function ClipThumbnail({ source }) {
  const [state, setState] = useState(source ? 'loading' : 'unavailable');
  const showFrame = ({ currentTarget: video }) => {
    if (!video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) setState('ready');
  };

  return (
    <>
      <div className="thumb-placeholder" aria-hidden="true">
        <ScopeMark className={state === 'loading' ? 'thumb-loading-mark' : undefined} />
      </div>
      {source && (
        <video src={source} className={state === 'ready' ? 'thumb-ready' : undefined}
          preload="metadata" muted playsInline aria-hidden="true"
          onLoadedMetadata={({ currentTarget: video }) => {
            if (Number.isFinite(video.duration) && video.duration > 0) {
              video.currentTime = Math.min(.5, video.duration / 2);
            }
          }}
          onLoadedData={showFrame} onSeeked={showFrame} onCanPlay={showFrame}
          onError={() => setState('unavailable')} />
      )}
    </>
  );
}

export default function ClipCard({ clip, children }) {
  const clipPath = `/clips/${clip._id}${clip.status === 'draft' ? '/edit' : ''}`;
  const source = fileUrl(clip.originalFile);
  return (
    <article className="card">
      <Link to={clipPath} className="thumb" aria-label={clip.title}>
        <ClipThumbnail key={source} source={source} />
        {clip.status !== 'ready' && <span className={`status status-${clip.status}`}>{clip.status}</span>}
      </Link>
      <div className="card-body">
        <h3 className="card-title"><Link to={clipPath}>{clip.title}</Link></h3>
        <p className="muted small">
          {clip.uploader?.username && <><CreatorName creator={clip.uploader} /> · </>}
          {clip.views} {clip.views === 1 ? 'view' : 'views'} · {timeAgo(clip.createdAt)}
          {clip.game && <> · <Link to={gameTagLink(clip.game)} className="tag-inline">{clip.game}</Link></>}
        </p>
        {children}
      </div>
    </article>
  );
}
