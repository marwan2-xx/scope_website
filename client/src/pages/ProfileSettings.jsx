import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ESPORTS_GAMES } from '../components/GameField.jsx';

function ProfilePicture() {
  const { user, updateAvatar } = useAuth();
  const toast = useToast();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const save = async (event) => {
    event.preventDefault();
    if (!file) return;
    setSaving(true);
    setError('');
    try {
      await updateAvatar(file);
      setFile(null);
      input.current.value = '';
      toast.success('Profile picture updated');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const image = file ? preview : fileUrl(user.avatarUrl);
  return (
    <form className="form" onSubmit={save}>
      <h2>Edit Profile Picture</h2>
      <div className="profile-initial profile-photo">
        {user.username.slice(0, 1).toUpperCase()}
        {image && <img key={image} src={image} alt="Profile picture preview"
          onError={(event) => { event.currentTarget.hidden = true; }} />}
      </div>
      <label>Profile picture
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" disabled={saving}
          onChange={(event) => {
            const selected = event.target.files[0];
            const tooLarge = selected?.size > 2 * 1024 * 1024;
            setFile(tooLarge ? null : selected || null);
            setError(tooLarge ? 'Choose an image no larger than 2 MB' : '');
            if (tooLarge) event.target.value = '';
          }} />
      </label>
      {error && <div className="alert" role="alert">{error}</div>}
      <button className="btn btn-primary" disabled={saving || !file}>{saving ? 'Uploading…' : 'Save picture'}</button>
    </form>
  );
}

export default function ProfileSettings({ preferences = false }) {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [value, setValue] = useState(preferences ? user.clipSort || 'newest' : user.username);
  const [preferredGame, setPreferredGame] = useState(user.preferredGame ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const title = preferences ? 'Content Preferences' : 'Edit Profile';

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateProfile(preferences
        ? { clipSort: value, preferredGame: preferredGame.trim() }
        : { username: value.trim() });
      toast.success(preferences ? 'Preferences saved' : 'Profile updated');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-wrap">
      <section className="panel form">
        <h1>{title}</h1>
        {!preferences && <ProfilePicture />}
        <form className="form" onSubmit={save}>
        {error && <div className="alert" role="alert">{error}</div>}
        {preferences ? (
          <label>Default homepage clip order
            <select value={value} onChange={(event) => setValue(event.target.value)} disabled={saving}>
              <option value="newest">Newest</option>
              <option value="popular">Most viewed</option>
              <option value="oldest">Oldest</option>
            </select>
          </label>
        ) : (
          <label>Username
            <input value={value} onChange={(event) => setValue(event.target.value)}
              minLength={3} maxLength={30} required disabled={saving} />
          </label>
        )}
        {preferences && (
          <label>Prioritize game on Home
            <input value={preferredGame} onChange={(event) => setPreferredGame(event.target.value)}
              list="preferred-game-options" placeholder="No preferred game" maxLength={100} disabled={saving} />
            <datalist id="preferred-game-options">
              {ESPORTS_GAMES.map((game) => <option key={game} value={game} />)}
            </datalist>
          </label>
        )}
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </form>
      </section>
    </div>
  );
}
