import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Logo from './Logo.jsx';
import { api, fileUrl } from '../api.js';

const PROFILE_LINKS = [
  ['/profile/edit', 'Edit Profile'],
  ['/live', 'Live'],
  ['/my-clips', 'My Clips'],
  ['/creator/analytics', 'Creator Analytics'],
  ['/profile/preferences', 'Content Preferences'],
];

export default function Navbar({ liveStatusRevision }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const profile = useRef(null);
  const profileButton = useRef(null);
  const userId = user?.id;
  const [broadcast, setBroadcast] = useState(null);
  const live = broadcast?.userId === userId ? broadcast?.live : null;
  const liveLabel = live === true ? 'You’re live' : live === false ? 'You’re offline' : 'Broadcast status unavailable';

  useEffect(() => {
    if (!userId) {
      setBroadcast(null);
      return;
    }
    let current = true;
    let timer;
    async function refresh() {
      try {
        const { live } = await api.get('/streams/mine/status');
        if (current) setBroadcast({ userId, live });
      } catch {
        if (current) setBroadcast(null);
      } finally {
        if (current) timer = setTimeout(refresh, 10000);
      }
    }
    void refresh();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [userId, liveStatusRevision]);

  useEffect(() => {
    if (!profileOpen) return;
    const closeOutside = (event) => {
      if (!profile.current?.contains(event.target)) setProfileOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setProfileOpen(false);
      profileButton.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [profileOpen]);

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    toast.success('Logged out');
    navigate('/');
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand"><Logo /></Link>
        <nav className="nav-links">
          <NavLink to="/" end className="btn btn-primary btn-sm">Home</NavLink>
          <NavLink to="/shorts" className="btn btn-ghost btn-sm">Shorts</NavLink>
          <NavLink to="/live" className="nav-live" aria-label={user ? `Live, ${liveLabel}` : undefined}
            title={user ? liveLabel : undefined}>
            Live
            {user && <span aria-hidden="true" className={`nav-live-dot${live ? ' is-live' : ''}`} />}
          </NavLink>
          {user ? (
            <>
              <NavLink to="/my-clips">My clips</NavLink>
              <Link to="/upload" className="btn btn-primary btn-sm">Upload clip</Link>
              <div className="nav-profile" ref={profile}>
                <button ref={profileButton} type="button" className="btn btn-ghost btn-sm profile-toggle"
                  aria-label={`Profile for ${user.username}`} aria-expanded={profileOpen}
                  aria-controls={profileOpen ? 'profile-panel' : undefined}
                  onClick={() => setProfileOpen((open) => !open)}>
                  <span className="profile-initial" aria-hidden="true">
                    {user.username.slice(0, 1).toUpperCase()}
                    {user.avatarUrl && <img key={user.avatarUrl} src={fileUrl(user.avatarUrl)} alt=""
                      onError={(event) => { event.currentTarget.hidden = true; }} />}
                  </span>
                  <span className="nav-user">{user.username}</span>
                </button>
                {profileOpen && (
                  <div id="profile-panel" className="profile-panel">
                    {PROFILE_LINKS.map(([to, label]) => (
                      <NavLink key={to} to={to} onClick={() => setProfileOpen(false)}>{label}</NavLink>
                    ))}
                    {user.role === 'admin' && (
                      <NavLink to="/moderation" onClick={() => setProfileOpen(false)}>Content moderation</NavLink>
                    )}
                    <button type="button" className="profile-logout" onClick={handleLogout}>Log out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="btn btn-primary btn-sm">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
