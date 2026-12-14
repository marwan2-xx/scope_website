const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('node:crypto');
const Clip = require('../models/Clip');
const Comment = require('../models/Comment');
const ClipLike = require('../models/ClipLike');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const transcodeQueue = require('../queues/transcodeQueue');
const { readSource, normalizeEdits } = require('../utils/videoEdits');

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  popular: { views: -1, createdAt: -1 },
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// urlPath looks like /uploads/raw/abc.mp4 -> delete the real file, ignore if missing
const removeFile = (urlPath) =>
  urlPath
    ? fs.unlink(path.join(__dirname, '..', '..', urlPath.replace(/^\//, ''))).catch(() => {})
    : Promise.resolve();

const canModify = (clip, user) => user.role === 'admin' || clip.uploader?.equals(user._id);

// POST /api/clips  (multipart: title, description, game, video)
exports.createClip = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Video file is required (field name: video)');
  const fileUrl = `/uploads/raw/${req.file.filename}`;
  const body = req.body || {};
  try {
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
    await removeFile(fileUrl); // don't leave orphan files when validation fails
    throw err;
  }
});

// GET /api/clips?q=&game=&sort=newest|oldest|popular&page=&limit=
async function listClips(req, res, filter) {
  const { q, game, uploader, sort = 'newest' } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);

  if (uploader !== undefined) {
    if (typeof uploader !== 'string' || !/^[\da-f]{24}$/i.test(uploader)) {
      throw httpError(400, 'Invalid uploader ID');
    }
    filter.uploader = uploader;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(String(q)), 'i');
    filter.$or = [{ title: rx }, { game: rx }];
  }
  if (game) filter.game = new RegExp(`^${escapeRegex(String(game))}$`, 'i');

  const [clips, total] = await Promise.all([
    Clip.find(filter)
      .sort(SORTS[sort] || SORTS.newest)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('uploader', 'username avatarUrl'),
    Clip.countDocuments(filter),
  ]);

  res.json({ clips, page, pages: Math.ceil(total / limit), total });
}

exports.getClips = asyncHandler((req, res) => listClips(req, res, { status: 'ready' }));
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
    const input = path.join(__dirname, '..', '..', clip.originalFile.replace(/^\//, ''));
    const { duration } = await readSource(input);
    const videoEdits = normalizeEdits(body.videoEdits, duration);
    await clip.validate();

    const editRevision = randomUUID();
    const updated = await Clip.findOneAndUpdate(
      { _id: clip._id, editStatus: { $ne: 'processing' } },
      { $set: {
        title: clip.title, description: clip.description, game: clip.game,
        videoEdits, editRevision, editStatus: 'processing',
      } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw httpError(409, 'A video edit is already rendering. Try again when it finishes.');
    try {
      await transcodeQueue.add('render-edit', { clipId: clip.id, editRevision });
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
  const clip = await Clip.findById(req.params.id);
  if (!clip) throw httpError(404, 'Clip not found');
  if (!canModify(clip, req.user)) throw httpError(403, 'You can only delete your own clips');

  await Promise.all([
    removeFile(clip.originalFile),
    Comment.deleteMany({ clipId: clip._id }),
    ClipLike.deleteMany({ clipId: clip._id }),
    clip.deleteOne(),
  ]);
  await fs.rm(path.join(__dirname, '..', '..', 'uploads', 'edits', clip.id), {
    recursive: true, force: true,
  }).catch(console.error);
  res.json({ message: 'Clip deleted' });
});
