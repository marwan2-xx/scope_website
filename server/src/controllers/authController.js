const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const { isStrongPassword } = require('../utils/validators');

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

const publicUser = (user) => ({
  id: user._id,
  username: user.username,
  email: user.email,
  role: user.role,
  avatarUrl: user.avatarUrl,
});

// POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { username, email, password } = req.body || {};

  if (!isStrongPassword(password)) {
    throw httpError(400, 'Password must be at least 8 characters and contain a letter and a number');
  }
  if (email && (await User.findOne({ email: email.toLowerCase() }))) {
    throw httpError(409, 'Email already registered');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ username, email, passwordHash });

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw httpError(400, 'Email and password are required');

  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw httpError(401, 'Invalid email or password');

  res.json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/logout (JWT is stateless: the client deletes the token)
exports.logout = (req, res) => res.json({ message: 'Logged out' });

// GET /api/auth/me
exports.me = (req, res) => res.json({ user: publicUser(req.user) });