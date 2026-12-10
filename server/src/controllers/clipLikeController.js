const Clip = require('../models/Clip');
const ClipLike = require('../models/ClipLike');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

async function findPublishedClip(id) {
  const clip = await Clip.exists({ _id: id, status: 'ready' });
  if (!clip) throw httpError(404, 'Clip not found');
  return clip._id;
}

async function likeSummary(clipId, user) {
  const [likes, ownLike] = await Promise.all([
    ClipLike.countDocuments({ clipId }),
    user ? ClipLike.exists({ _id: `${clipId}:${user.id}` }) : null,
  ]);
  return { likes, liked: Boolean(ownLike) };
}

exports.getLikes = asyncHandler(async (req, res) => {
  const clipId = await findPublishedClip(req.params.id);
  res.json(await likeSummary(clipId, req.user));
});

exports.setLike = asyncHandler(async (req, res) => {
  const { liked } = req.body || {};
  if (typeof liked !== 'boolean') throw httpError(400, 'Choose whether to like the clip');
  const clipId = await findPublishedClip(req.params.id);
  const filter = { _id: `${clipId}:${req.user.id}` };
  if (liked) {
    try {
      await ClipLike.updateOne(filter, { $setOnInsert: { clipId } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  } else {
    await ClipLike.deleteOne(filter);
  }
  res.json(await likeSummary(clipId, req.user));
});
