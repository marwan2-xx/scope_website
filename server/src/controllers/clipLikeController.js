const Clip = require('../models/Clip');
const ClipLike = require('../models/ClipLike');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

async function findPublishedClip(id) {
  const clip = await Clip.exists({ _id: id, status: 'ready' });
  if (!clip) throw httpError(404, 'Clip not found');
  return clip._id;
}

const likeType = { $in: ['like', null] };

async function reactionSummary(clipId, user) {
  const [counts, own] = await Promise.all([
    ClipLike.aggregate([
      { $match: { clipId } },
      { $group: { _id: { $ifNull: ['$type', 'like'] }, count: { $sum: 1 } } },
    ]),
    user ? ClipLike.findById(`${clipId}:${user.id}`).select('type') : null,
  ]);
  return {
    reactionCounts: Object.fromEntries(counts.map(({ _id, count }) => [_id, count])),
    reaction: own?.type ?? null,
  };
}

async function likeSummary(clipId, user) {
  const { reactionCounts, reaction } = await reactionSummary(clipId, user);
  return { likes: reactionCounts.like ?? 0, liked: reaction === 'like' };
}

async function setReaction(clipId, userId, type, removeLikeOnly = false) {
  const filter = { _id: `${clipId}:${userId}` };
  if (type === null) {
    await ClipLike.deleteOne(removeLikeOnly ? { ...filter, type: likeType } : filter);
    return;
  }
  const update = { $set: { type }, $setOnInsert: { clipId } };
  try {
    await ClipLike.updateOne(filter, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await ClipLike.updateOne(filter, update);
  }
}

exports.getLikes = asyncHandler(async (req, res) => {
  const clipId = await findPublishedClip(req.params.id);
  res.set('Cache-Control', 'no-store').json(await likeSummary(clipId, req.user));
});

exports.setLike = asyncHandler(async (req, res) => {
  const { liked } = req.body || {};
  if (typeof liked !== 'boolean') throw httpError(400, 'Choose whether to like the clip');
  const clipId = await findPublishedClip(req.params.id);
  await setReaction(clipId, req.user.id, liked ? 'like' : null, true);
  res.json(await likeSummary(clipId, req.user));
});

exports.getReactions = asyncHandler(async (req, res) => {
  const clipId = await findPublishedClip(req.params.id);
  res.set('Cache-Control', 'no-store').json(await reactionSummary(clipId, req.user));
});

exports.setReaction = asyncHandler(async (req, res) => {
  const type = req.body?.type;
  if (type !== null && !ClipLike.schema.path('type').enumValues.includes(type)) {
    throw httpError(400, 'Unknown reaction type');
  }
  const clipId = await findPublishedClip(req.params.id);
  await setReaction(clipId, req.user.id, type);
  res.json(await reactionSummary(clipId, req.user));
});
