import { useState } from 'react';
import ClipReactions from './ClipReactions.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { CreatorAvatar, CreatorName } from './Creator.jsx';

export default function ShortActions({ clip, onComments, commentsOpen }) {
  const toast = useToast();
  const [shareLink, setShareLink] = useState('');

  const share = async () => {
    const url = new URL(`/clips/${clip._id}`, window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ title: clip.title, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Clip link copied');
    } catch {
      setShareLink(url);
    }
  };

  return (
    <aside className="panel short-actions" aria-label="Creator and clip actions">
      {clip.uploader?.username && (
        <div className="short-creator">
          <CreatorAvatar creator={clip.uploader} />
          <CreatorName creator={clip.uploader} />
        </div>
      )}
      <ClipReactions key={clip._id} clipId={clip._id} returnTo="/shorts" />
      <div className="row short-action-buttons">
        <button id="short-comments-toggle" type="button" className="btn btn-ghost btn-sm"
          aria-expanded={commentsOpen} aria-controls={commentsOpen ? 'shorts-comments-panel' : undefined}
          onClick={onComments}>Comments</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={share}>Share</button>
      </div>
      {shareLink && <input aria-label="Share link" readOnly value={shareLink} onFocus={(event) => event.target.select()} />}
    </aside>
  );
}
