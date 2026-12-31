import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { ScopeMark } from '../components/Logo.jsx';
import { Empty, ErrorBox, Loading } from '../components/States.jsx';
import VideoPlayer from '../components/VideoPlayer.jsx';
import ShortActions from '../components/ShortActions.jsx';
import Comments from '../components/Comments.jsx';
import { usePersistentState, useElementScrollRestoration } from '../useHistoryMemory.js';

const viewedClipIds = new Set();

function scrollToClip(feed, index) {
  const item = feed?.children[index];
  if (!item) return false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  feed.scrollTo({ top: item.offsetTop, behavior: reducedMotion ? 'auto' : 'smooth' });
  return true;
}

export default function Shorts() {
  const location = useLocation();
  const historyScope = location.key;
  const feed = useRef(null);
  const viewed = useRef(viewedClipIds);
  const waitingToAdvance = useRef(null);
  const [commentsId, setCommentsId] = useState(null);
  const [clips, setClips] = usePersistentState('clips', [], historyScope);
  const [active, setActive] = usePersistentState('active', 0, historyScope);
  const [page, setPage] = usePersistentState('page', 1, historyScope);
  const [loadedPage, setLoadedPage] = usePersistentState('loadedPage', 0, historyScope);
  const [hasMore, setHasMore] = usePersistentState('hasMore', false, historyScope);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const commentsOpen = Boolean(commentsId && clips[active]?._id === commentsId);
  useElementScrollRestoration('shorts-feed', feed, clips.length > 0);

  useEffect(() => {
    let current = true;
    setError('');
    api.get(`/clips?sort=newest&page=${page}&limit=12`)
      .then((result) => {
        if (!current) return;
        setClips((existing) => {
          const ids = new Set(existing.map((clip) => clip._id));
          return [...existing, ...result.clips.filter((clip) => !ids.has(clip._id))];
        });
        setHasMore(page < result.pages);
        setLoadedPage(page);
      })
      .catch((err) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [page, retry]);

  useEffect(() => {
    if (hasMore && page === loadedPage && active >= clips.length - 3) {
      setPage(page + 1);
    }
  }, [active, clips.length, hasMore, loadedPage, page]);

  useEffect(() => {
    if (!feed.current) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.find((entry) => entry.intersectionRatio >= .65);
      if (visible) {
        const next = Number(visible.target.dataset.index);
        setActive(next);
        setCommentsId((id) => id === clips[next]?._id ? id : null);
      }
    }, { root: feed.current, threshold: .65 });
    for (const slide of feed.current.children) observer.observe(slide);
    return () => observer.disconnect();
  }, [clips]);

  useEffect(() => {
    const finished = waitingToAdvance.current;
    if (finished === null || commentsOpen) return;
    if (finished !== active || scrollToClip(feed.current, active + 1) || (!hasMore && page === loadedPage)) {
      waitingToAdvance.current = null;
    }
  }, [active, clips.length, hasMore, loadedPage, page, commentsOpen]);

  const move = (offset) => {
    waitingToAdvance.current = null;
    scrollToClip(feed.current, active + offset);
  };
  const advance = () => {
    if (commentsOpen) {
      waitingToAdvance.current = active;
      return;
    }
    if (!scrollToClip(feed.current, active + 1) && (hasMore || page > loadedPage)) {
      waitingToAdvance.current = active;
    }
  };
  const recordView = (id) => {
    if (viewed.current.has(id)) return;
    viewed.current.add(id);
    api.post(`/clips/${id}/views`).catch(() => viewed.current.delete(id));
  };
  const retryLoad = () => setRetry((attempt) => attempt + 1);
  const closeComments = () => {
    setCommentsId(null);
    document.getElementById('short-comments-toggle')?.focus({ preventScroll: true });
  };

  return (
    <section className={`shorts-page${commentsOpen ? ' shorts-page-comments' : ''}`} aria-label="Shorts">
      {!clips.length && error && <ErrorBox message={error} onRetry={retryLoad} />}
      {!clips.length && !error && (loadedPage ? <Empty title="No published clips yet" /> : <Loading label="Loading shorts…" />)}
      {clips.length > 0 && (
        <>
          <div ref={feed} className="shorts-feed" role="region" tabIndex={0} aria-label="Scrollable shorts feed"
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
              event.preventDefault();
              move(event.key === 'ArrowUp' ? -1 : 1);
            }}>
            {clips.map((clip, index) => (
              <article key={clip._id} data-index={index}
                className={`shorts-slide${index === active && commentsOpen ? ' shorts-slide-comments' : ''}`}
                aria-label={clip.title}>
                <div className="shorts-frame">
                  {index === active
                        ? <VideoPlayer clip={clip} autoPlay blurBackdrop onEnded={advance} onFirstPlayback={() => recordView(clip._id)} />
                    : <div className="shorts-placeholder"><ScopeMark /></div>}
                  <div className="shorts-caption">
                    <h1><Link to={`/clips/${clip._id}`}>{clip.title}</Link></h1>
                    {clip.game && <span>{clip.game}</span>}
                  </div>
                </div>
                {index === active && (
                  <div className="shorts-side">
                    <ShortActions clip={clip} commentsOpen={commentsOpen}
                      onComments={() => commentsOpen ? closeComments() : setCommentsId(clip._id)} />
                    {commentsOpen && (
                      <section id="shorts-comments-panel" className="panel shorts-comments"
                        aria-label={`Comments on ${clip.title}`}
                        onKeyDown={(event) => { if (event.key === 'Escape') closeComments(); }}>
                        <div className="row shorts-comments-heading">
                          <h2>Comments</h2>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={closeComments}>Close</button>
                        </div>
                        <div className="shorts-comments-body">
                          <Comments key={clip._id} clipId={clip._id} />
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
          <div className="shorts-navigation" aria-label="Shorts navigation">
            <button type="button" className="btn btn-ghost" aria-label="Previous clip" disabled={active === 0}
              onClick={() => move(-1)}>↑</button>
            <button type="button" className="btn btn-ghost" aria-label="Next clip" disabled={active >= clips.length - 1}
              onClick={() => move(1)}>↓</button>
          </div>
          {error && <div className="shorts-feedback"><ErrorBox message={error} onRetry={retryLoad} /></div>}
        </>
      )}
    </section>
  );
}
