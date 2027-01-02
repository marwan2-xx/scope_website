const fs = require('fs/promises');
const media = require('../utils/mediaStorage');
const { randomUUID } = require('node:crypto');
const Clip = require('../models/Clip');
const User = require('../models/User');
const normalizePreferredGames = require('../utils/preferredGames');
const Comment = require('../models/Comment');
const ClipLike = require('../models/ClipLike');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const transcodeQueue = require('../queues/transcodeQueue');
const { readSource, normalizeEdits, hasVideoEdits } = require('../utils/videoEdits');

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  popular: { views: -1, createdAt: -1 },
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_CLIP_BYTES = 150_000_000;
const RAW_UPLOAD_KEY = /^\/uploads\/raw\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$/;
const canModify = (clip, user) => user.role === 'admin' || clip.uploader?.equals(user._id);

function queueEdit(clip) {
  return transcodeQueue.add('render-edit', { clipId: clip.id, editRevision: clip.editRevision }, {
    attempts: 2,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: { count: 20, age: 86_400 },
  });
}

// POST /api/clips  (multipart: title, description, game, video)
exports.createClip = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Video file is required (field name: video)');
  const fileUrl = `/uploads/raw/${req.file.filename}`;
  const body = req.body || {};
  try {
    await media.uploadFile(fileUrl, req.file.path);
    const clip = await Clip.create({
      title: body.title,
      description: body.description,
      game: body.game,
      originalFile: fileUrl,
      status: 'draft',
      uploader: req.user._id,
    });

    res.status(201).json({ clip });
  } catch (err) {
    await media.deleteFile(fileUrl).catch(console.error);
    throw err;
  } finally {
    if (media.enabled) await fs.rm(req.file.path, { force: true }).catch(console.error);
  }
});

exports.createUploadUrl = asyncHandler(async (req, res) => {
  if (!media.enabled) return res.json({ direct: false });
  const { contentType, size } = req.body || {};
  if (contentType !== 'video/mp4') throw httpError(400, 'Only MP4 videos are allowed');
  if (!Number.isInteger(size) || size <= 0 || size > MAX_CLIP_BYTES) {
    throw httpError(400, 'Video file must be between 1 byte and 150 MB');
  }
  const objectKey = `/uploads/raw/${randomUUID()}.mp4`;
  const uploadUrl = await media.presignUpload(objectKey, size, contentType);
  res.json({ direct: true, uploadUrl, objectKey });
});

exports.createDirectClip = asyncHandler(async (req, res) => {
  if (!media.enabled) throw httpError(503, 'Direct upload is unavailable');
  const body = req.body || {};
  const { objectKey } = body;
  if (typeof objectKey !== 'string' || !RAW_UPLOAD_KEY.test(objectKey)) {
    throw httpError(400, 'Invalid upload key');
  }
  const existing = await Clip.exists({ originalFile: objectKey });
  if (existing) throw httpError(409, 'This upload has already been finalized');

  const object = await media.headObject(objectKey);
  if (!object) throw httpError(400, 'Uploaded video was not found');
  if (!object.size || object.size > MAX_CLIP_BYTES || object.contentType !== 'video/mp4') {
    await media.deleteFile(objectKey).catch(console.error);
    throw httpError(400, 'Uploaded video must be an MP4 up to 150 MB');
  }

  try {
    const clip = await Clip.create({
      title: body.title,
      description: body.description,
      game: body.game,
      originalFile: objectKey,
      status: 'draft',
      uploader: req.user._id,
    });
    res.status(201).json({ clip });
  } catch (err) {
    await media.deleteFile(objectKey).catch(console.error);
    throw err;
  }
});

// GET /api/clips?q=&game=&sort=newest|oldest|popular&page=&limit=
async function listClips(req, res, filter, matchUploaderNames = false) {
  const { q, game, uploader, preferredGame, sort = 'newest' } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);

  if (uploader !== undefined) {
    if (typeof uploader !== 'string' || !/^[\da-f]{24}$/i.test(uploader)) {
      throw httpError(400, 'Invalid uploader ID');
    }
    filter.uploader = uploader;
  }
  if (q) {
    const search = String(q).trim();
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: rx }, { game: rx }];
    if (matchUploaderNames && search && search.length <= 30 && uploader === undefined) {
      const matchingUsers = await User.find({ username: rx }).select('_id').lean();
      if (matchingUsers.length) {
        filter.$or.push({ uploader: { $in: matchingUsers.map((user) => user._id) } });
      }
    }
  }
  if (game) filter.game = new RegExp(`^${escapeRegex(String(game))}$`, 'i');

  const order = SORTS[sort] || SORTS.newest;
  const skip = (page - 1) * limit;
  const priorities = normalizePreferredGames([preferredGame ?? []].flat()) ?? [];
  const prioritize = matchUploaderNames && !game && uploader === undefined && priorities.length > 0;
  const clipsQuery = prioritize
    ? Clip.aggregate([
      { $match: filter },
      { $set: { gamePriority: { $switch: {
        branches: priorities.map((title, index) => ({
          case: { $regexMatch: {
            input: { $ifNull: ['$game', ''] },
            regex: new RegExp(`^${escapeRegex(title)}$`, 'i'),
          } },
          then: index,
        })),
        default: priorities.length,
      } } } },
      { $sort: { gamePriority: 1, ...order, _id: 1 } },
      { $skip: skip },
      { $limit: limit },
      { $unset: 'gamePriority' },
    ]).then((results) => Clip.populate(results, { path: 'uploader', select: 'username avatarUrl' }))
    : Clip.find(filter).sort(order).skip(skip).limit(limit).populate('uploader', 'username avatarUrl');
  const [clips, total] = await Promise.all([clipsQuery, Clip.countDocuments(filter)]);

  res.json({ clips, page, pages: Math.ceil(total / limit), total });
}

exports.getClips = asyncHandler((req, res) => listClips(req, res, { status: 'ready' }, true));
exports.getModerationClips = asyncHandler((req, res) => listClips(req, res, {}));

// GET /api/clips/mine
exports.getMyClips = asyncHandler(async (req, res) => {
  const clips = await Clip.find({ uploader: req.user._id }).sort(SORTS.newest).populate('uploader', 'username avatarUrl');
  res.json({ clips });
});

// GET /api/clips/:id
exports.getClip = asyncHandler(async (req, res) => {
  const clip = await Clip.findById(req.params.id);
  if (!clip || (clip.status !== 'ready' && !(req.user && canModify(clip, req.user)))) {
    throw httpError(404, 'Clip not found');
  }
  await clip.populate('uploader', 'username avatarUrl');
  res.json({ clip });
});

// Older published edits still have their edit instructions and unedited source.
exports.prepareEditorSource = asyncHandler(async (req, res) => {
  const clip = await Clip.findById(req.params.id);
  if (!clip) throw httpError(404, 'Clip not found');
  if (!canModify(clip, req.user)) throw httpError(403, 'You can only edit your own clips');
  if (clip.status !== 'ready' || clip.editStatus !== 'ready' ||
      !clip.originalFile || !clip.hlsMasterPlaylist ||
      !hasVideoEdits(clip.videoEdits)) {
    return res.json({ clip });
  }

  const editRevision = randomUUID();
  const updated = await Clip.findOneAndUpdate(
    { _id: clip._id, editStatus: 'ready', editRevision: clip.editRevision ?? null, originalFile: clip.originalFile },
    { $set: { editRevision, editStatus: 'processing' } },
    { returnDocument: 'after' }
  );
  if (!updated) {
    const current = await Clip.findById(clip._id);
    if (!current) throw httpError(404, 'Clip not found');
    return res.json({ clip: current });
  }
  try {
    await queueEdit(updated);
  } catch (error) {
    await Clip.updateOne({ _id: clip._id, editRevision, editStatus: 'processing' }, { editStatus: 'ready' });
    throw error;
  }
  res.json({ clip: updated });
});

// POST /api/clips/:id/views
exports.recordView = asyncHandler(async (req, res) => {
  const clip = await Clip.findOneAndUpdate(
    { _id: req.params.id, status: 'ready' },
    { $inc: { views: 1 } },
    { returnDocument: 'after' }
  ).select('views');
  if (!clip) throw httpError(404, 'Clip not found');
  res.json({ views: clip.views });
});

// PATCH /api/clips/:id  (title, description, game)
exports.updateClip = asyncHandler(async (req, res) => {
  const clip = await Clip.findById(req.params.id);
  if (!clip) throw httpError(404, 'Clip not found');
  if (!canModify(clip, req.user)) throw httpError(403, 'You can only modify your own clips');

  const body = req.body || {};
  ['title', 'description', 'game'].forEach((f) => {
    if (body[f] !== undefined) clip[f] = body[f];
  });
  if (body.videoEdits !== undefined) {
    if (!clip.originalFile) throw httpError(400, 'The original video is unavailable');
    const { duration } = await media.withSource(clip.originalFile, readSource);
    const videoEdits = normalizeEdits(body.videoEdits, duration);
    await clip.validate();

    const editRevision = randomUUID();
    const updated = await Clip.findOneAndUpdate(
      { _id: clip._id, originalFile: clip.originalFile, editStatus: { $ne: 'processing' } },
      { $set: {
        title: clip.title, description: clip.description, game: clip.game,
        videoEdits, editRevision, editStatus: 'processing',
      } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw httpError(409, 'A video edit is already rendering. Try again when it finishes.');
    try {
      await queueEdit(updated);
    } catch (err) {
      await Clip.updateOne({ _id: clip._id, editRevision, editStatus: 'processing' }, { editStatus: 'failed' });
      throw err;
    }
    return res.status(202).json({ clip: updated });
  }
  await clip.save(); // runs schema validation
  res.json({ clip });
});

// DELETE /api/clips/:id
exports.deleteClip = asyncHandler(async (req, res) => {
  const clip = await Clip.findById(req.params.id).select('+supersededSource');
  if (!clip) throw httpError(404, 'Clip not found');
  if (!canModify(clip, req.user)) throw httpError(403, 'You can only delete your own clips');

  await Promise.all([
    clip.originalFile && media.deleteFile(clip.originalFile),
    clip.supersededSource && media.deleteFile(clip.supersededSource),
    media.deleteDirectory(`/uploads/media/${clip.id}`),
  ]);
  await Promise.all([
    Comment.deleteMany({ clipId: clip._id }),
    ClipLike.deleteMany({ clipId: clip._id }),
    clip.deleteOne(),
  ]);
  res.json({ message: 'Clip deleted' });
});
