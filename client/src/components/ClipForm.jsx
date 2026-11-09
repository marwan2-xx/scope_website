import { useState } from 'react';

// Used by the edit dialog; the Upload page has its own form because it also sends a file.
export default function ClipForm({ initial, onSubmit, onCancel, busy }) {
  const [form, setForm] = useState({ title: initial.title, game: initial.game || '', description: initial.description || '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }} className="form">
      <label>Title<input value={form.title} onChange={set('title')} maxLength={100} required /></label>
      <label>Game<input value={form.game} onChange={set('game')} /></label>
      <label>Description<textarea rows={4} value={form.description} onChange={set('description')} maxLength={1000} /></label>
      <div className="row end">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}