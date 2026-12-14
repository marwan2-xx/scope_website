import { useState } from 'react';
import GameField from './GameField.jsx';

export default function ClipForm({ initial, onSubmit, onCancel, busy, children, submitLabel = 'Save changes', submitDisabled }) {
  const [form, setForm] = useState({ title: initial.title, game: initial.game || '', description: initial.description || '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const details = (
    <div className="form">
      <label>Title<input value={form.title} onChange={set('title')} maxLength={100} required disabled={busy} /></label>
      <GameField value={form.game} onChange={(game) => setForm((current) => ({ ...current, game }))} disabled={busy} />
      <label>Description<textarea rows={4} value={form.description} onChange={set('description')} maxLength={1000} disabled={busy} /></label>
    </div>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit({ ...form, game: form.game.trim() }); }} className="form">
      <div className="row end clip-editor-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || submitDisabled}>{busy ? 'Please wait…' : submitLabel}</button>
      </div>
      {children ? children(details) : details}
    </form>
  );
}
