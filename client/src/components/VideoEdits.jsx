import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '../api.js';

export const emptyVideoEdits = { cuts: [], captions: [], border: { size: 0, color: '#000000' } };

function RangeList({ name, items, onChange, cursor, duration, limit }) {
  const captions = name === 'Caption';
  const add = () => {
    const start = Number(Math.min(cursor, Math.max(0, duration - 0.1)).toFixed(3));
    const end = Number(Math.min(duration, start + (captions ? 3 : 1)).toFixed(3));
    onChange([...items, captions ? { start, end, text: '' } : { start, end }]);
  };
  const update = (index, field, value) => {
    onChange(items.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };
  return (
    <fieldset className="edit-tools">
      <legend>{captions ? 'Captions' : 'Cuts'}</legend>
      {items.map((item, index) => (
        <div className="edit-range" key={index}>
          {captions && (
            <label>Caption {index + 1}
              <input value={item.text} maxLength={200} required
                onChange={(event) => update(index, 'text', event.target.value)} />
            </label>
          )}
          {['start', 'end'].map((field) => (
            <label key={field}>{field === 'start' ? 'Start (seconds)' : 'End (seconds)'}
              <input aria-label={`${name} ${index + 1} ${field} time in seconds`} type="number"
                min="0" max={duration ? duration + 0.001 : undefined} step="any" required
                value={item[field]} onChange={(event) => update(index, field, event.target.value === ''
                  ? '' : event.target.valueAsNumber)} />
            </label>
          ))}
          <button type="button" className="btn btn-ghost" aria-label={`Remove ${name.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn btn-ghost" onClick={add} disabled={!duration || items.length >= limit}>
        Add {name.toLowerCase()} at playhead
      </button>
    </fieldset>
  );
}

export default function VideoEdits({ source, edits, onChange, disabled }) {
  const video = useRef(null);
  const [duration, setDuration] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [previewCuts, setPreviewCuts] = useState(false);
  const [shortSide, setShortSide] = useState(0);
  const { cuts, captions, border } = edits;
  const caption = captions.find(({ start, end }) => cursor >= start && cursor < end);
  const update = (field) => (value) => onChange({ ...edits, [field]: value });

  useEffect(() => {
    const player = video.current;
    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight, videoWidth, videoHeight } = player;
      if (videoWidth && videoHeight) {
        const scale = Math.min(clientWidth / videoWidth, clientHeight / videoHeight);
        setShortSide(Math.min(videoWidth, videoHeight) * scale);
      }
    });
    observer.observe(player);
    return () => observer.disconnect();
  }, []);

  const updatePlayhead = () => {
    const player = video.current;
    const cut = previewCuts && !player.paused && cuts.find(({ start, end }) =>
      Number.isFinite(end) && player.currentTime >= start && player.currentTime < end);
    if (cut) player.currentTime = Math.min(cut.end, player.duration);
    setCursor(player.currentTime);
  };

  return (
    <div className="video-editing">
      <h2>Video edits</h2>
      <div className="edit-preview">
        <video ref={video} controls playsInline preload="metadata" src={fileUrl(source)}
          aria-label="Clip preview" onTimeUpdate={updatePlayhead} onPlay={updatePlayhead}
          onLoadedMetadata={(event) => {
            const player = event.currentTarget;
            setDuration(player.duration);
            setShortSide(Math.min(player.clientWidth, player.clientHeight));
          }} />
        <div className="edit-preview-overlay" aria-hidden="true"
          style={{ boxShadow: `inset 0 0 0 ${shortSide * border.size / 100}px ${border.color}` }}>
          {caption?.text && <span>{caption.text}</span>}
        </div>
      </div>
      <label className="edit-checkbox">
        <input type="checkbox" checked={previewCuts} onChange={(event) => setPreviewCuts(event.target.checked)} />
        Skip cuts during preview
      </label>
      <p className="muted">Playhead {cursor.toFixed(2)}s / {duration.toFixed(2)}s. All times refer to the original video.</p>
      <fieldset className="edit-tools" disabled={disabled}>
        <RangeList name="Cut" items={cuts} onChange={update('cuts')} cursor={cursor} duration={duration} limit={20} />
        <RangeList name="Caption" items={captions} onChange={update('captions')} cursor={cursor} duration={duration} limit={50} />
        <fieldset className="edit-tools">
          <legend>Border</legend>
          <label>Thickness ({border.size}% of the shorter side)
            <input type="range" min="0" max="20" value={border.size}
              onChange={(event) => update('border')({ ...border, size: event.target.valueAsNumber })} />
          </label>
          <label>Color
            <input type="color" value={border.color}
              onChange={(event) => update('border')({ ...border, color: event.target.value })} />
          </label>
        </fieldset>
      </fieldset>
    </div>
  );
}
