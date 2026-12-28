import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '../api.js';
import useReveal from '../useReveal.js';

export const emptyVideoEdits = { cuts: [], captions: [], border: { size: 0, color: '#000000' } };
const EDIT_MODES = [
  ['details', 'Details'], ['cuts', 'Cuts'], ['captions', 'Captions'],
  ['audio', 'Audio censorship'], ['blur', 'Blur'], ['border', 'Border'],
];

function RangeList({ name, items, onChange, cursor, duration, limit, region, onSelect }) {
  const captions = name === 'Caption';
  const ranges = useReveal(items.length);
  const add = () => {
    const start = Number(Math.min(cursor, Math.max(0, duration - 0.1)).toFixed(3));
    const end = Number(Math.min(duration, start + (captions ? 3 : 1)).toFixed(3));
    onChange([...items, { start, end, ...(captions ? { text: '' } : region) }]);
    onSelect?.(items.length);
  };
  const update = (index, field, value) => {
    onChange(items.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };
  return (
    <fieldset className="edit-tools" ref={ranges}>
      <button type="button" className="btn btn-ghost" onClick={add} disabled={!duration || items.length >= limit}>
        Add {name.toLowerCase()} at playhead
      </button>
      {items.map((item, index) => (
        <div className="edit-range" key={index}>
          {region && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSelect(index)}>
              Position box {index + 1}
            </button>
          )}
          {captions && (
            <label>Caption {index + 1}
              <input value={item.text} maxLength={200} required
                onChange={(event) => update(index, 'text', event.target.value)} />
            </label>
          )}
          {['start', 'end'].map((field) => (
            <div className="edit-time" key={field}>
              <label>{field === 'start' ? 'Start (seconds)' : 'End (seconds)'}
                <input aria-label={`${name} ${index + 1} ${field} time in seconds`} type="number"
                  min="0" max={duration ? duration + 0.001 : undefined} step="any" required
                  value={item[field]} onChange={(event) => update(index, field, event.target.value === ''
                    ? '' : event.target.valueAsNumber)} />
              </label>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!duration}
                onClick={() => update(index, field, Number(cursor.toFixed(3)))}>
                {field === 'start' ? 'Set start here' : 'Set end here'}
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost" aria-label={`Remove ${name.toLowerCase()} ${index + 1}`}
            onClick={() => {
              onChange(items.filter((_, i) => i !== index));
              onSelect?.(null);
            }}>Remove</button>
        </div>
      ))}
    </fieldset>
  );
}

function previewError(edits, duration) {
  for (const [label, items, allowOverlap] of [
    ['Cuts', edits.cuts], ['Captions', edits.captions],
    ['Audio beep ranges', edits.beepRanges || [], true], ['Blur regions', edits.blurRegions || [], true],
  ]) {
    const sorted = [...items].sort((a, b) => a.start - b.start);
    if (sorted.some(({ start, end }) => !Number.isFinite(start) || !Number.isFinite(end) ||
      start < 0 || end > duration + 0.001 || end - start < 0.05)) {
      return `${label} need a start and end within the clip, at least 0.05 seconds apart.`;
    }
    if (!allowOverlap && sorted.some((item, index) => index > 0 && item.start < sorted[index - 1].end)) {
      return `${label} cannot overlap.`;
    }
  }
  if (edits.captions.some(({ text }) => !text.trim())) return 'Enter text for each caption.';
  const removed = edits.cuts.reduce((total, { start, end }) => total + end - start, 0);
  if (duration - removed < Math.min(duration, 0.1)) return 'Leave at least 0.1 seconds of video.';
  return '';
}

export default function VideoEdits({ source, sourceLabel = 'Original video', edits, appliedEdits, onChange, onApply, hasUnappliedEdits, disabled, details }) {
  const video = useRef(null);
  const beep = useRef(null);
  const [duration, setDuration] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [previewApplied, setPreviewApplied] = useState(false);
  const [error, setError] = useState('');
  const [shortSide, setShortSide] = useState(0);
  const [selectedBlur, setSelectedBlur] = useState(null);
  const [mode, setMode] = useState('details');
  const modeContent = useReveal(mode);
  const previewStatus = useReveal(previewApplied);
  const { cuts, captions, border } = edits;
  const blurRegions = edits.blurRegions || [];
  const blurBox = blurRegions[selectedBlur];
  const activeBlur = previewApplied
    ? (appliedEdits.blurRegions || []).filter(({ start, end }) => cursor >= start && cursor < end)
    : [];
  const caption = previewApplied && appliedEdits.captions.find(({ start, end }) => cursor >= start && cursor < end);
  const isCensored = (time) => appliedEdits.beepRanges?.some(({ start, end }) => time >= start && time < end);
  const update = (field) => (value) => {
    setError('');
    onChange({ ...edits, [field]: value });
  };
  const positionBlur = (index) => {
    setSelectedBlur(index);
    if (index === null) return;
    setPreviewApplied(false);
    video.current.pause();
    video.current.scrollIntoView({ block: 'nearest' });
  };
  const blurStyle = ({ x, y, width, height }) => ({
    left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`,
  });

  useEffect(() => {
    return () => {
      beep.current?.context.close().catch(() => {});
      beep.current = null;
    };
  }, []);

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

  useEffect(() => {
    const player = video.current;
    let frame;
    let mutedBeforeCensor;
    const syncAudio = () => {
      const censored = previewApplied && isCensored(player.currentTime);
      if (censored) {
        mutedBeforeCensor ??= player.muted;
        if (!player.muted) player.muted = true;
      } else if (mutedBeforeCensor !== undefined) {
        player.muted = mutedBeforeCensor;
        mutedBeforeCensor = undefined;
      }
      if (beep.current) {
        beep.current.gain.gain.value = censored && !player.paused && !player.seeking && !player.ended && !mutedBeforeCensor
          ? (appliedEdits.beepVolume ?? 18) / 100 * player.volume : 0;
      }
    };
    const tick = () => {
      const cut = previewApplied && !player.seeking && appliedEdits.cuts.find(({ start, end }) =>
        player.currentTime >= start && player.currentTime < end);
      if (cut) player.currentTime = Math.min(cut.end, player.duration);
      syncAudio();
      setCursor(player.currentTime);
      if (!player.paused && !player.ended) frame = requestAnimationFrame(tick);
    };
    const start = () => { cancelAnimationFrame(frame); tick(); };
    player.addEventListener('play', start);
    player.addEventListener('seeking', syncAudio);
    player.addEventListener('timeupdate', syncAudio);
    player.addEventListener('volumechange', syncAudio);
    player.addEventListener('pause', syncAudio);
    player.addEventListener('ended', syncAudio);
    start();
    return () => {
      player.removeEventListener('play', start);
      player.removeEventListener('seeking', syncAudio);
      player.removeEventListener('timeupdate', syncAudio);
      player.removeEventListener('volumechange', syncAudio);
      player.removeEventListener('pause', syncAudio);
      player.removeEventListener('ended', syncAudio);
      cancelAnimationFrame(frame);
      if (beep.current) beep.current.gain.gain.value = 0;
      if (mutedBeforeCensor !== undefined) player.muted = mutedBeforeCensor;
    };
  }, [previewApplied, appliedEdits]);

  const apply = () => {
    const { muteRanges, ...currentEdits } = edits;
    const nextEdits = muteRanges && !currentEdits.beepRanges
      ? { ...currentEdits, beepRanges: muteRanges } : currentEdits;
    const message = previewError(nextEdits, duration);
    setError(message);
    if (message) return;
    if (muteRanges) onChange(nextEdits);
    onApply(nextEdits);
    if (nextEdits.beepRanges?.length) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!beep.current && AudioContext) {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = 1000;
        gain.gain.value = 0;
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        beep.current = { context, gain };
      }
      beep.current?.context.resume().catch(() => {});
    }
    setPreviewApplied(true);
    const player = video.current;
    const leadingCut = edits.cuts.find(({ start }) => start === 0);
    player.currentTime = leadingCut?.end || 0;
    setCursor(player.currentTime);
    player.scrollIntoView({ block: 'nearest' });
    player.play().catch(() => {});
  };

  return (
    <div className="clip-editor-workspace">
      <section className="panel video-editing" aria-label="Video preview">
      <div className="edit-preview">
        <video ref={video} controls playsInline preload="metadata" src={fileUrl(source)}
          aria-label="Clip preview" onTimeUpdate={(event) => setCursor(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => {
            const player = event.currentTarget;
            setDuration(player.duration);
            setShortSide(Math.min(player.clientWidth, player.clientHeight));
          }} />
        {activeBlur.map((box, index) => (
          <div key={index} className="edit-blur-box" style={blurStyle(box)} aria-hidden="true" />
        ))}
        {!previewApplied && mode === 'blur' && blurBox && (
          <div className="edit-blur-box edit-blur-selected" style={blurStyle(blurBox)} aria-hidden="true" />
        )}
        <div className="edit-preview-overlay" aria-hidden="true"
          style={{ boxShadow: previewApplied
            ? `inset 0 0 0 ${shortSide * appliedEdits.border.size / 100}px ${appliedEdits.border.color}`
            : undefined }}>
          {caption?.text && <span>{caption.text}</span>}
        </div>
      </div>
      <div className="row clip-preview-status" ref={previewStatus}>
        <span className="muted">{previewApplied ? 'Applied preview' : sourceLabel} · {cursor.toFixed(2)}s / {duration.toFixed(2)}s
          {previewApplied && isCensored(cursor) && ' · Audio censored'}
        </span>
        {previewApplied && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreviewApplied(false)}>Show source</button>
        )}
      </div>
      </section>
      <section className="panel clip-editor-controls" aria-label="Editing controls">
        <div className="row clip-editor-apply">
          <button type="button" className="btn btn-ghost" disabled={disabled || !duration} onClick={apply}>
            Apply and preview
          </button>
          {hasUnappliedEdits && <span className="muted">Apply your changes before publishing.</span>}
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row clip-editor-modes" role="group" aria-label="Editing mode">
          {EDIT_MODES.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value}
              className={`btn btn-sm ${mode === value ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setMode(value)}>{label}</button>
          ))}
        </div>
        <div className="clip-mode-content" ref={modeContent}>
        <h2>{EDIT_MODES.find(([value]) => value === mode)[1]}</h2>
        {['cuts', 'captions', 'audio', 'blur'].includes(mode) &&
          <p className="muted small">Set start and end from the playhead. Times refer to the original video.</p>}
        <div hidden={mode !== 'details'} onInvalidCapture={(event) => {
          if (mode === 'details') return;
          event.preventDefault();
          const field = event.target;
          setMode('details');
          requestAnimationFrame(() => field.reportValidity());
        }}>{details}</div>
        <fieldset className="edit-tools" disabled={disabled} hidden={mode === 'details'}>
        {mode === 'cuts' && <RangeList name="Cut" items={cuts} onChange={update('cuts')} cursor={cursor} duration={duration} limit={20} />}
        {mode === 'captions' && <RangeList name="Caption" items={captions} onChange={update('captions')} cursor={cursor} duration={duration} limit={50} />}
        {mode === 'audio' && (
          <>
            <label>Beep volume ({edits.beepVolume ?? 18}%)
              <input type="range" min="0" max="100" value={edits.beepVolume ?? 18}
                onChange={(event) => update('beepVolume')(event.target.valueAsNumber)} />
            </label>
            <RangeList name="Beep range" items={edits.beepRanges ?? edits.muteRanges ?? []}
              onChange={update('beepRanges')} cursor={cursor} duration={duration} limit={50} />
          </>
        )}
        {mode === 'blur' && <>
        <RangeList name="Blur region" items={blurRegions}
          onChange={update('blurRegions')} cursor={cursor} duration={duration} limit={12}
          region={{ x: 40, y: 40, width: 20, height: 20 }} onSelect={positionBlur} />
        {blurBox && (
          <fieldset className="edit-tools">
            <legend>Position and size for blur box {selectedBlur + 1}</legend>
            <div className="edit-range">
              {[
                ['x', 'Left', 0, 100 - blurBox.width],
                ['y', 'Top', 0, 100 - blurBox.height],
                ['width', 'Width', 2, 100 - blurBox.x],
                ['height', 'Height', 2, 100 - blurBox.y],
              ].map(([field, label, min, max]) => (
                <label key={field}>{label} ({blurBox[field]}%)
                  <input type="range" min={min} max={max} value={blurBox[field]}
                    onChange={(event) => {
                      setPreviewApplied(false);
                      const value = event.target.valueAsNumber;
                      update('blurRegions')(blurRegions.map((box, index) =>
                        index === selectedBlur ? { ...box, [field]: value } : box));
                    }} />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        </>}
        {mode === 'border' && (
        <fieldset className="edit-tools">
          <label>Thickness ({border.size}% of the shorter side)
            <input type="range" min="0" max="20" value={border.size}
              onChange={(event) => update('border')({ ...border, size: event.target.valueAsNumber })} />
          </label>
          <label>Color
            <input type="color" value={border.color}
              onChange={(event) => update('border')({ ...border, color: event.target.value })} />
          </label>
        </fieldset>
        )}
        </fieldset>
        </div>
      </section>
    </div>
  );
}
