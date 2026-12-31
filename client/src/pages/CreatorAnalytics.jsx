import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Empty, ErrorBox, Loading } from '../components/States.jsx';
import { usePersistentState, useWindowScrollRestoration } from '../useHistoryMemory.js';

const REACTIONS = [
  ['like', 'Like', '👍'],
  ['love', 'Love', '❤️'],
  ['fire', 'Fire', '🔥'],
  ['laugh', 'Laugh', '😂'],
];

const METRICS = [['clips', 'Published clips'], ['views', 'Views'], ['reactions', 'Reactions'], ['comments', 'Comments']];
const number = new Intl.NumberFormat();

function ReactionBreakdown({ counts, align = 'start' }) {
  const items = REACTIONS.filter(([type]) => (counts?.[type] ?? 0) > 0);
  if (!items.length) return null;
  const label = items.map(([type, name]) => `${counts[type]} ${name}`).join(', ');
  return (
    <span className={`muted small analytics-reactions${align === 'end' ? ' end' : ''}`} aria-label={label}>
      {items.map(([type, , emoji]) => (
        <span key={type} aria-hidden="true">{emoji} {number.format(counts[type])}</span>
      ))}
    </span>
  );
}

export default function CreatorAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = usePersistentState('sort', 'views');
  const [page, setPage] = usePersistentState('page', 1);
  const [revision, setRevision] = useState(0);
  useWindowScrollRestoration(!loading && Boolean(data));
  const refresh = () => setRevision((current) => current + 1);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ sort, page });
    api.get(`/clips/mine/analytics?${params}`)
      .then((result) => {
        if (!current) return;
        if (page > 1 && result.clips.length === 0) {
          setPage(Math.max(1, result.pages));
          return;
        }
        setData(result);
      })
      .catch((err) => { if (current) setError(err.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [page, revision, sort]);

  return (
    <section className="creator-analytics">
      <header className="row between">
        <div>
          <h1>Creator Analytics</h1>
          <p className="muted">All-time performance of your published clips.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={refresh} disabled={loading}>Refresh</button>
      </header>
      {data && (
        <dl className="analytics-metrics">
          {METRICS.map(([key, label]) => (
            <div className="panel" key={key}>
              <dt>{label}</dt>
              <dd>{number.format(data.totals[key])}</dd>
              {key === 'reactions' && <ReactionBreakdown counts={data.totals.reactionCounts} />}
            </div>
          ))}
        </dl>
      )}
      <section className="panel analytics-performance" aria-labelledby="clip-performance-title">
        <div className="row between">
          <h2 id="clip-performance-title">Clip performance</h2>
          <select value={sort} aria-label="Sort clip performance" onChange={(event) => {
            setSort(event.target.value);
            setPage(1);
          }}>
            <option value="views">Most viewed</option>
            <option value="newest">Newest</option>
          </select>
        </div>
        {loading && <Loading label="Loading analytics…" />}
        {!loading && error && <ErrorBox message={error} onRetry={refresh} />}
        {!loading && !error && data && (data.clips.length ? (
          <>
            <div className="analytics-table-wrap">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th scope="col">Clip</th>
                    <th scope="col">Views</th>
                    <th scope="col">Reactions</th>
                    <th scope="col">Comments</th>
                  </tr>
                </thead>
                <tbody>
                  {data.clips.map((clip) => (
                    <tr key={clip._id}>
                      <th scope="row">
                        <Link to={`/clips/${clip._id}`}>{clip.title}</Link>
                        {clip.game && <div className="muted small">{clip.game}</div>}
                      </th>
                      <td>
                        <div className="analytics-views">
                          {data.totals.peakViews > 0 && (
                            <span className="analytics-bar" aria-hidden="true">
                              <span style={{ width: `${100 * clip.views / data.totals.peakViews}%` }} />
                            </span>
                          )}
                          <span>{number.format(clip.views)}</span>
                        </div>
                      </td>
                      <td>
                        <div>{number.format(clip.reactions ?? 0)}</div>
                        <ReactionBreakdown counts={clip.reactionCounts} align="end" />
                      </td>
                      <td>{number.format(clip.comments)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.pages > 1 && (
              <div className="pager">
                <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1}
                  onClick={() => setPage(page - 1)}>Previous</button>
                <span className="muted small">Page {page} of {data.pages}</span>
                <button type="button" className="btn btn-ghost btn-sm" disabled={page >= data.pages}
                  onClick={() => setPage(page + 1)}>Next</button>
              </div>
            )}
          </>
        ) : <Empty title="No published clips yet"><Link to="/my-clips">Go to My Clips</Link></Empty>)}
      </section>
    </section>
  );
}
