import { Link } from 'react-router-dom';
import { fileUrl } from '../api.js';

export function CreatorName({ creator }) {
  if (!creator?.username) return null;
  return creator._id
    ? <Link to={`/users/${creator._id}`} className="creator-name">{creator.username}</Link>
    : creator.username;
}

export function CreatorAvatar({ creator }) {
  const source = fileUrl(creator?.avatarUrl);
  return (
    <div className="profile-initial creator-avatar" aria-hidden="true">
      {creator?.username?.[0]?.toUpperCase() || '?'}
      {source && <img key={source} src={source} alt="" onError={(event) => {
        event.currentTarget.hidden = true;
      }} />}
    </div>
  );
}

export function CreatorTile({ creator }) {
  if (!creator?.username) return null;
  if (!creator._id) return <span>{creator.username}</span>;
  return (
    <Link to={`/users/${creator._id}`} className="btn btn-ghost">
      <CreatorAvatar creator={creator} />
      {creator.username}
    </Link>
  );
}
