import { useEffect, useState } from 'react';
import { api } from '../api.js';
import ClipCard from '../components/ClipCard.jsx';
import LiveCreators from '../components/LiveCreators.jsx';
import ProfileSearchResults from '../components/ProfileSearchResults.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSearchParams } from 'react-router-dom';
import { ESPORTS_GAMES } from '../components/GameField.jsx';
import { Loading, ErrorBox, Empty } from '../components/States.jsx';
import { usePersistentState, useWindowScrollRestoration } from '../useHistoryMemory.js';

export default function Home() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const game = params.get('game') || '';
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const [sortOverride, setSort] = usePersistentState('sortOverride', null);
  const sort = sortOverride ?? user?.clipSort ?? 'newest';
  const preferredGames = user?.preferredGames;
  const legacyPreferredGame = user?.preferredGame;
  const [data, setData] = useState({ clips: [], pages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useWindowScrollRestoration(!loading);

  const updateParam = (key, value, replace = false) => {
    const next = new URLSearchParams(params);
    if (key !== 'page') next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  };
  const setPage = (nextPage) => updateParam('page', nextPage === 1 ? '' : String(nextPage));

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    const params = new URLSearchParams({ sort, page, limit: 12 });
    if (search) params.set('q', search);
    if (game) params.set('game', game);
    else for (const title of preferredGames ?? (legacyPreferredGame ? [legacyPreferredGame] : [])) {
      params.append('preferredGame', title);
    }
    const timer = setTimeout(() => {
      api.get(`/clips?${params}`)
        .then((d) => !cancelled && setData(d))
        .catch((e) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setLoading(false));
    }, search ? 350 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search, game, preferredGames, legacyPreferredGame, sort, page, tick]);

  const filtered = search || game;

  return (
    <>
      <section className="hero">
        <h1>Every clutch, one scope away.</h1>
        <p className="muted">Watch and share the best gameplay clips from the community.</p>
      </section>

      <LiveCreators />
      <div className="toolbar">
        <input type="search" className="grow" placeholder="Search clips, games, or usernames"
          value={search} onChange={(e) => updateParam('q', e.target.value, true)} aria-label="Search clips and profiles" />
        <select value={game} onChange={(e) => updateParam('game', e.target.value)} aria-label="Filter by game">
          <option value="">All games</option>
          {ESPORTS_GAMES.map((title) => <option key={title} value={title}>{title}</option>)}
        </select>
        <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort clips">
          <option value="newest">Newest</option>
          <option value="popular">Most viewed</option>
          <option value="oldest">Oldest</option>
        </select>
      </div>

      {search.trim() && <ProfileSearchResults key={search.trim()} query={search.trim()} />}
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
