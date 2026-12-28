import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadClip } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import GameField from '../components/GameField.jsx';

const MAX_MB = 150;
const BYTES_PER_MB = 1_000_000;

export default function Upload() {
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', game: '', description: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const pick = (e) => {
    const f = e.target.files[0];
    setError('');
    if (!f) return setFile(null);
    if (f.type !== 'video/mp4') { setFile(null); e.target.value = ''; return setError('Only .mp4 files are allowed'); }
    if (f.size > MAX_MB * BYTES_PER_MB) { setFile(null); e.target.value = ''; return setError(`File too large (max ${MAX_MB} MB)`); }
    setFile(f);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setError('Choose an .mp4 file to upload');
    const fd = new FormData();
    fd.append('title', form.title);
    fd.append('game', form.game.trim());
    fd.append('description', form.description);
    fd.append('video', file); // field name must be "video"
    setBusy(true); setError(''); setProgress(0);
    try {
      const { clip } = await uploadClip(fd, setProgress);
      toast.success('Draft uploaded');
      navigate(`/clips/${clip._id}/edit`, { replace: true });
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <form className="panel form wide" onSubmit={submit}>
        <h1>Upload a clip</h1>
        {error && <div className="alert" role="alert">{error}</div>}
        <label className="dropzone">
          <input type="file" accept="video/mp4" onChange={pick} disabled={busy} />
          <span>{file ? `${file.name} (${(file.size / BYTES_PER_MB).toFixed(1)} MB)` : `Choose an .mp4 file, up to ${MAX_MB} MB`}</span>
        </label>
        <label>Title<input value={form.title} onChange={set('title')} maxLength={100} required disabled={busy} /></label>
        <GameField value={form.game} onChange={(game) => setForm((current) => ({ ...current, game }))} disabled={busy} />
        <label>Description<textarea rows={4} value={form.description} onChange={set('description')} maxLength={1000} disabled={busy} /></label>
        {busy && (
          <div className="progress" aria-label="Upload progress">
            <div style={{ width: `${progress}%` }} />
            <span>{progress < 100 ? `Uploading ${progress}%` : 'Saving draft…'}</span>
          </div>
        )}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Uploading…' : 'Upload clip'}</button>
      </form>
    </div>
  );
}
