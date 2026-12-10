import { useEffect, useState } from 'react';
import { api } from '../api.js';
import ClipCard from '../components/ClipCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Loading, ErrorBox, Empty } from '../components/States.jsx';

export default function Home() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState(''); // debounced copy of q
  const [game, setGame] = useState('');
  const [sortOverride, setSort] = useState(null);
  const sort = sortOverride ?? user?.clipSort ?? 'newest';
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ clips: [], pages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(q); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    const params = new URLSearchParams({ sort, page, limit: 12 });
    if (search) params.set('q', search);
    if (game) params.set('game', game);
    api.get(`/clips?${params}`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [search, game, sort, page, tick]);

  const filtered = search || game;

  return (
    <>
      <section className="hero">
        <h1>Every clutch, one scope away.</h1>
        <p className="muted">Watch and share the best gameplay clips from the community.</p>
      </section>

      <div className="toolbar">
        <input type="search" className="grow" placeholder="Search clips by title or game"
          value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search clips" />
        <input placeholder="Filter by game" value={game}
          onChange={(e) => { setGame(e.target.value); setPage(1); }} aria-label="Filter by game" />
        <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort clips">
          <option value="newest">Newest</option>
          <option value="popular">Most viewed</option>
          <option value="oldest">Oldest</option>
        </select>
      </div>

      {loading && <Loading label="Loading clips…" />}
      {error && <ErrorBox message={error} onRetry={() => setTick((t) => t + 1)} />}
      {!loading && !error && data.clips.length === 0 && (
        <Empty title={filtered ? 'No clips match your search' : 'No clips yet'}>
          <p className="muted">{filtered ? 'Try different words or clear the filters.' : 'Upload the first one from the Upload clip button.'}</p>
        </Empty>
      )}

      {!loading && !error && data.clips.length > 0 && (
        <>
          <div className="grid">{data.clips.map((c) => <ClipCard key={c._id} clip={c} />)}</div>
          {data.pages > 1 && (
            <div className="pager">
              <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="muted small">Page {data.page} of {data.pages}</span>
              <button className="btn btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </>
  );
}
