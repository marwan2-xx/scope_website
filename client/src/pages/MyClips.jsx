import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import ClipCard from '../components/ClipCard.jsx';
import { Loading, ErrorBox, Empty } from '../components/States.jsx';
import { usePersistentState, useWindowScrollRestoration } from '../useHistoryMemory.js';

export default function MyClips({ moderation = false }) {
  const toast = useToast();
  const [clips, setClips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = usePersistentState('search', '');
  const [page, setPage] = usePersistentState('page', 1);
  const [pages, setPages] = useState(0);
  const [revision, setRevision] = useState(0);
  useWindowScrollRestoration(!loading);
  const reload = () => setRevision((current) => current + 1);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    const params = new URLSearchParams({ page, q: search });
    api.get(moderation ? `/clips/moderation?${params}` : '/clips/mine')
      .then((result) => {
        if (!active) return;
        if (moderation && page > Math.max(1, result.pages)) {
          setPage(Math.max(1, result.pages));
          return;
        }
        setClips(result.clips);
        setPages(result.pages ?? 0);
      })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [moderation, page, revision, search]);

  const remove = async (clip) => {
    if (!window.confirm(`Delete "${clip.title}"? This removes the video and its comments.`)) return;
    try {
      await api.del(`/clips/${clip._id}`);
      setClips(clips.filter((c) => c._id !== clip._id));
      if (moderation) reload();
      toast.success('Clip deleted');
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="row between">
        <h1>{moderation ? 'Content moderation' : 'My clips'}</h1>
        {!moderation && <Link to="/upload" className="btn btn-primary">Upload clip</Link>}
      </div>
      {moderation && (
        <form className="toolbar" onSubmit={(event) => {
          event.preventDefault();
          setSearch(new FormData(event.currentTarget).get('q').trim());
          setPage(1);
        }}>
          <input className="grow" type="search" name="q" aria-label="Search clips"
            defaultValue={search} placeholder="Search clips by title or game" />
          <button className="btn btn-ghost" type="submit">Search</button>
        </form>
      )}
      {loading && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!loading && !error && clips.length === 0 && (
        <Empty title={moderation ? 'No clips found' : 'You have not uploaded anything yet'}>
          {!moderation && <Link to="/upload" className="btn btn-primary">Upload your first clip</Link>}
        </Empty>
      )}
      <div className="grid">
        {(!moderation || (!loading && !error)) && clips.map((c) => (
          <ClipCard key={c._id} clip={c}>
            <div className="row">
              <Link className="btn btn-ghost btn-sm" to={`${moderation ? '/moderation' : ''}/clips/${c._id}/edit`}>Edit</Link>
              <button className="btn btn-danger btn-sm" onClick={() => remove(c)}>Delete</button>
            </div>
          </ClipCard>
        ))}
      </div>
      {moderation && !loading && !error && pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted small">Page {page} of {pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

    </>
  );
}
