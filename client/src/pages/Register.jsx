import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

// Mirrors the server rules so people get feedback before sending the request
const validate = ({ username, email, password }) => {
  const errs = {};
  if (username.trim().length < 3) errs.username = 'Username must be at least 3 characters';
  if (!/^\S+@\S+\.\S+$/.test(email)) errs.email = 'Enter a valid email address';
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    errs.password = 'Use at least 8 characters with a letter and a number';
  return errs;
};

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs); setServerError('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await register(form.username.trim(), form.email, form.password);
      toast.success('Account created');
      navigate('/');
    } catch (err) { setServerError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <form className="panel form" onSubmit={submit} noValidate>
        <h1>Create your account</h1>
        {serverError && <div className="alert" role="alert">{serverError}</div>}
        <label>Username
          <input value={form.username} onChange={set('username')} maxLength={30} autoComplete="username" />
          {errors.username && <span className="field-error">{errors.username}</span>}
        </label>
        <label>Email
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
          {errors.email && <span className="field-error">{errors.email}</span>}
        </label>
        <label>Password
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
          {errors.password && <span className="field-error">{errors.password}</span>}
        </label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating account…' : 'Sign up'}</button>
        <p className="muted small">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </div>
  );
}