import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Logo from './Logo.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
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
          <NavLink to="/live">Live</NavLink>
          {user ? (
            <>
              <NavLink to="/my-clips">My clips</NavLink>
              <Link to="/upload" className="btn btn-primary btn-sm">Upload clip</Link>
              <span className="nav-user" title={user.email}>{user.username}</span>
              <button className="btn btn-ghost btn-sm" onClick={handleLogout}>Log out</button>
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
