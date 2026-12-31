import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import ClipCard from '../components/ClipCard.jsx';
import { CreatorAvatar } from '../components/Creator.jsx';
import { Empty, ErrorBox, Loading } from '../components/States.jsx';
import { usePersistentState, useWindowScrollRestoration } from '../useHistoryMemory.js';

export default function PublicProfile() {
  const { id } = useParams();
  return <Profile key={id} id={id} />;
}

function Profile({ id }) {
  const [profile, setProfile] = useState(null);
  const [data, setData] = useState(null);
  const [page, setPage] = usePersistentState('page', 1);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  useWindowScrollRestoration(Boolean(data));

  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    const query = new URLSearchParams({ uploader: id, page, limit: 12 });
    Promise.all([api.get(`/users/${id}`), api.get(`/clips?${query}`)])
      .then(([{ user }, clips]) => {
        if (!current) return;
        setProfile(user);
        setData(clips);
      })
      .catch((err) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [id, page, retry]);

  return (
    <section className="public-profile">
      {profile && (
        <header className="panel row public-profile-header">
          <CreatorAvatar creator={profile} />
          <h1>{profile.username}</h1>
        </header>
      )}
      {error && <ErrorBox message={error} onRetry={() => setRetry((attempt) => attempt + 1)} />}
      {!data && !error && <Loading label="Loading profile…" />}
      {data && (
        <>
          <h2>Published clips</h2>
          {data.clips.length ? <div className="grid">{data.clips.map((clip) => <ClipCard key={clip._id} clip={clip} />)}</div>
            : <Empty title="No published clips yet" />}
          {data.pages > 1 && (
            <div className="pager">
              <button type="button" className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>Page {page} of {data.pages}</span>
              <button type="button" className="btn btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
