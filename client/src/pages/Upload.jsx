import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadClip } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';

const MAX_MB = 500;
const CUSTOM_GAME = '__custom_game__';

// Esports Charts 2026 peak-viewership ranking, checked December 10, 2026.
const ESPORTS_GAMES = [
  'Mobile Legends: Bang Bang',
  'League of Legends',
  'Counter-Strike',
  'Dota 2',
  'PUBG Mobile',
  'Valorant',
  'Free Fire',
  'Fortnite',
  'PUBG: Battlegrounds',
  'Honor of Kings',
  'Arena of Valor',
  'Battlegrounds Mobile India',
  'Rocket League',
  'Apex Legends',
  'EA Sports FC Online',
  'Overwatch',
  'Call of Duty',
  'Magic Chess: Go Go',
  'GeoGuessr',
  'Call of Duty: Warzone',
];

export default function Upload() {
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', game: '', description: '' });
  const [customGame, setCustomGame] = useState('');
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
    if (f.size > MAX_MB * 1024 * 1024) { setFile(null); e.target.value = ''; return setError(`File too large (max ${MAX_MB} MB)`); }
    setFile(f);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setError('Choose an .mp4 file to upload');
    const game = form.game === CUSTOM_GAME ? customGame.trim() : form.game;
    if (form.game === CUSTOM_GAME && !game) return setError('Enter the name of the game');
    const fd = new FormData();
    fd.append('title', form.title);
    fd.append('game', game);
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
          <span>{file ? `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)` : `Choose an .mp4 file, up to ${MAX_MB} MB`}</span>
        </label>
        <label>Title<input value={form.title} onChange={set('title')} maxLength={100} required disabled={busy} /></label>
        <label>Game
          <select value={form.game} onChange={set('game')} disabled={busy}>
            <option value={CUSTOM_GAME}>Add a game manually</option>
            {ESPORTS_GAMES.map((game) => <option key={game} value={game}>{game}</option>)}
            <option value="">No game selected</option>
          </select>
        </label>
        {form.game === CUSTOM_GAME && (
          <label>Game name
            <input value={customGame} onChange={(e) => setCustomGame(e.target.value)} required disabled={busy} />
          </label>
        )}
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
