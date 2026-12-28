import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { CreatorTile } from './Creator.jsx';
import { ErrorBox, Loading } from './States.jsx';

export default function ProfileSearchResults({ query }) {
  const [profiles, setProfiles] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api.get('/users?' + new URLSearchParams({ q: query }))
        .then(({ users }) => { if (current) setProfiles(users); })
        .catch((err) => { if (current) setError(err.message); });
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, attempt]);

  return (
    <section aria-labelledby="profile-search-heading">
      <h2 id="profile-search-heading">Profiles</h2>
      {error && <ErrorBox message={error} onRetry={() => {
        setError('');
        setAttempt((previous) => previous + 1);
      }} />}
      {!profiles && !error && <Loading label="Searching profiles…" />}
      {profiles?.length === 0 && <p className="muted">No matching profiles.</p>}
      {profiles && (
        <div className="row">
          {profiles.map((profile) => (
            <CreatorTile key={profile._id} creator={profile} />
          ))}
        </div>
      )}
    </section>
  );
}
