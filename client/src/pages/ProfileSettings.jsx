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
  const [preferredGames, setPreferredGames] = useState(() =>
    user.preferredGames ?? (user.preferredGame ? [user.preferredGame] : []));
  const [gameTitle, setGameTitle] = useState('');
  const [drag, setDrag] = useState(null);
  const gameList = useRef(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const title = preferences ? 'Content Preferences' : 'Edit Profile';
  const canAddGame = !saving && preferredGames.length < 10 && gameTitle.trim() &&
    !preferredGames.some((game) => game.toLowerCase() === gameTitle.trim().toLowerCase());

  const addGame = () => {
    if (!canAddGame) return;
    setPreferredGames([...preferredGames, gameTitle.trim()]);
    setGameTitle('');
  };

  const moveGame = (from, to) => {
    setPreferredGames((games) => {
      const next = [...games];
      const [game] = next.splice(from, 1);
      next.splice(to, 0, game);
      return next;
    });
  };

  const gameAtPointer = (event) => {
    const tile = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-game-index]');
    return tile?.parentElement === gameList.current ? Number(tile.dataset.gameIndex) : null;
  };

  const startGameDrag = (event, index) => {
    if (saving || drag || preferredGames.length < 2 || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ from: index, over: index, pointerId: event.pointerId });
  };

  const moveGameDrag = (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const over = gameAtPointer(event);
    if (over !== drag.over) setDrag({ ...drag, over });
  };

  const finishGameDrag = (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const target = gameAtPointer(event);
    if (target !== null && target !== drag.from) moveGame(drag.from, target);
    setDrag(null);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateProfile(preferences
        ? { clipSort: value, preferredGames }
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
          <div className="form">
            <label>Priority games on Home ({preferredGames.length}/10)
              <input value={gameTitle} onChange={(event) => setGameTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  addGame();
                }}
                list="preferred-game-options" placeholder="Choose or type a game" maxLength={100}
                disabled={saving || preferredGames.length === 10} />
            </label>
            <datalist id="preferred-game-options">
              {ESPORTS_GAMES.map((game) => <option key={game} value={game} />)}
            </datalist>
            <button type="button" className="btn btn-ghost" disabled={!canAddGame} onClick={addGame}>Add game</button>
            {preferredGames.length > 0 && (
              <ol className="preferred-games" ref={gameList} aria-label="Games by priority">
                {preferredGames.map((game, index) => (
                  <li key={game} className="preferred-game-tile" data-game-index={index}
                    data-dragging={drag?.from === index || undefined}
                    data-drop={drag?.over === index && drag.from !== index
                      ? (drag.from < index ? 'after' : 'before') : undefined}>
                    <div className="row preferred-game-row">
                      <span className="preferred-game-handle" data-draggable={!saving && preferredGames.length > 1}
                        onPointerDown={(event) => startGameDrag(event, index)}
                        onPointerMove={moveGameDrag} onPointerUp={finishGameDrag}
                        onLostPointerCapture={() => setDrag(null)}>
                        <span className="preferred-game-grip" aria-hidden="true">⠿</span>
                        {game}
                      </span>
                      <div className="row preferred-game-actions">
                        <button type="button" className="btn btn-sm btn-ghost" aria-label={`Move ${game} up`}
                          disabled={saving || index === 0} onClick={() => moveGame(index, index - 1)}>↑</button>
                        <button type="button" className="btn btn-sm btn-ghost" aria-label={`Move ${game} down`}
                          disabled={saving || index === preferredGames.length - 1} onClick={() => moveGame(index, index + 1)}>↓</button>
                        <button type="button" className="btn btn-sm btn-ghost" aria-label={`Remove ${game}`}
                          disabled={saving} onClick={() => setPreferredGames(preferredGames.filter((title) => title !== game))}>
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </form>
      </section>
    </div>
  );
}
