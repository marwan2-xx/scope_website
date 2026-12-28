const router = require('express').Router();
const User = require('../models/User');
const Clip = require('../models/Clip');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

router.get('/', asyncHandler(async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > 30) return res.json({ users: [] });

  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = await User.aggregate([
    { $match: { username: new RegExp(literal, 'i') } },
    { $sort: { username: 1, _id: 1 } },
    { $lookup: {
      from: Clip.collection.name,
      localField: '_id',
      foreignField: 'uploader',
      pipeline: [
        { $match: { status: 'ready' } },
        { $limit: 1 },
        { $project: { _id: 1 } },
      ],
      as: 'publishedClips',
    } },
    { $match: { 'publishedClips.0': { $exists: true } } },
    { $limit: 12 },
    { $project: { username: 1, avatarUrl: 1 } },
  ]);
  res.json({ users });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('username avatarUrl');
  if (!user) throw httpError(404, 'Profile not found');
  res.json({ user });
}));

module.exports = router;
