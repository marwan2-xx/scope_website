const media = require('../utils/mediaStorage');
const bcrypt = require('bcryptjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const { isStrongPassword } = require('../utils/validators');
const normalizePreferredGames = require('../utils/preferredGames');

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
  clipSort: user.clipSort,
  preferredGame: user.preferredGames?.[0] ?? (user.preferredGames ? '' : user.preferredGame),
  preferredGames: user.preferredGames ?? (user.preferredGame ? [user.preferredGame] : []),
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

exports.updateMe = asyncHandler(async (req, res) => {
  const { username, clipSort, preferredGame, preferredGames } = req.body || {};
  if (username !== undefined) {
    if (typeof username !== 'string') throw httpError(400, 'Enter a username');
    req.user.username = username;
  }
  if (clipSort !== undefined) {
    if (!['newest', 'popular', 'oldest'].includes(clipSort)) throw httpError(400, 'Choose a clip sort order');
    req.user.clipSort = clipSort;
  }
  if (preferredGames !== undefined || preferredGame !== undefined) {
    const requested = preferredGames !== undefined ? preferredGames
      : typeof preferredGame === 'string' && !preferredGame.trim() ? [] : [preferredGame];
    const titles = normalizePreferredGames(requested);
    if (!titles) {
      throw httpError(400, 'Enter up to 10 distinct game titles of 1–100 characters');
    }
    req.user.preferredGames = titles;
    req.user.preferredGame = undefined;
  }
  await req.user.save();
  res.json({ user: publicUser(req.user) });
});

const avatarDirectory = path.join(__dirname, '..', '..', 'uploads', 'avatars');

exports.updateAvatar = asyncHandler(async (req, res) => {
  const image = req.file?.buffer;
  const signature = image?.subarray(0, 12).toString('hex') || '';
  const extension = signature.startsWith('89504e470d0a1a0a') ? 'png'
    : signature.startsWith('ffd8ff') ? 'jpg'
    : /^52494646[\da-f]{8}57454250$/.test(signature) ? 'webp' : '';
  if (!extension) throw httpError(400, 'Choose a JPEG, PNG, or WebP image');

  const filename = `${randomUUID()}.${extension}`;
  const avatarUrl = `/uploads/avatars/${filename}`;
  const destination = path.join(avatarDirectory, filename);
  await fs.mkdir(avatarDirectory, { recursive: true });
  await fs.writeFile(destination, image, { flag: 'wx' });
  let user;
  try {
    await media.uploadFile(avatarUrl, destination);
    user = await User.findByIdAndUpdate(req.user._id, { $set: { avatarUrl } }, { returnDocument: 'before' });
    if (!user) throw httpError(404, 'User not found');
  } catch (error) {
    await media.deleteFile(avatarUrl).catch(console.error);
    throw error;
  } finally {
    if (media.enabled) await fs.rm(destination, { force: true }).catch(console.error);
  }

  const previous = /^\/uploads\/avatars\/([\da-f-]{36}\.(?:jpg|png|webp))$/.exec(user.avatarUrl);
  if (previous) await media.deleteFile(user.avatarUrl).catch(console.error);
  res.json({ user: { ...publicUser(user), avatarUrl } });
});
