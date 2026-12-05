import { useState } from 'react';

export default function ClipForm({ initial, onSubmit, onCancel, busy, children, submitLabel = 'Save changes', submitDisabled }) {
  const [form, setForm] = useState({ title: initial.title, game: initial.game || '', description: initial.description || '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }} className="form">
      <label>Title<input value={form.title} onChange={set('title')} maxLength={100} required disabled={busy} /></label>
      <label>Game<input value={form.game} onChange={set('game')} disabled={busy} /></label>
      <label>Description<textarea rows={4} value={form.description} onChange={set('description')} maxLength={1000} disabled={busy} /></label>
      {children}
      <div className="row end">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || submitDisabled}>{busy ? 'Please wait…' : submitLabel}</button>
      </div>
    </form>
  );
}
