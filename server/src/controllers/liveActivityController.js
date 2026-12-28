const { obsEnabled } = require('../config/streaming');
const Stream = require('../models/Stream');
const LiveComment = require('../models/LiveComment');
const LiveReaction = require('../models/LiveReaction');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

async function findStream(id) {
  const stream = await Stream.findOne({ _id: id, ...(!obsEnabled && { source: { $ne: 'obs' } }) }).select('status');
  if (!stream) throw httpError(404, 'Stream not found');
  return stream;
}

async function requireLiveStream(id) {
  const stream = await findStream(id);
  if (stream.status !== 'live') throw httpError(409, 'This broadcast is no longer live');
  return stream;
}

exports.getActivity = asyncHandler(async (req, res) => {
  const stream = await findStream(req.params.id);
  const [comments, reactions] = await Promise.all([
    LiveComment.find({ streamId: stream._id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(50)
      .populate('author', 'username'),
    LiveReaction.aggregate([
      { $match: { streamId: stream._id } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]),
  ]);
  const reactionCounts = Object.fromEntries(reactions.map(({ _id, count }) => [_id, count]));
  res.set('Cache-Control', 'no-store').json({ comments: comments.reverse(), reactionCounts });
});

exports.addComment = asyncHandler(async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 500) throw httpError(400, 'Enter a comment between 1 and 500 characters');
  const stream = await requireLiveStream(req.params.id);
  await LiveComment.create({ streamId: stream._id, author: req.user._id, text });
  res.status(201).end();
});

exports.addReaction = asyncHandler(async (req, res) => {
  const type = req.body?.type;
  if (!LiveReaction.schema.path('type').enumValues.includes(type)) {
    throw httpError(400, 'Unknown reaction type');
  }
  const stream = await requireLiveStream(req.params.id);
  await LiveReaction.create({ streamId: stream._id, userId: req.user._id, type });
  res.status(201).end();
});
