const router = require('express').Router();
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

router.get('/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('username avatarUrl');
  if (!user) throw httpError(404, 'Profile not found');
  res.json({ user });
}));

module.exports = router;
