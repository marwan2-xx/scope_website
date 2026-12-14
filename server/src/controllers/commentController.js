const Clip = require('../models/Clip');
const Comment = require('../models/Comment');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/clips/:clipId/comments?page=&limit=
exports.getComments = asyncHandler(async (req, res) => {
  const { clipId } = req.params;
  if (!(await Clip.exists({ _id: clipId, status: 'ready' }))) throw httpError(404, 'Clip not found');

  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);

  const [comments, total] = await Promise.all([
    Comment.find({ clipId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', 'username avatarUrl'),
    Comment.countDocuments({ clipId }),
  ]);

  res.json({ comments, page, pages: Math.ceil(total / limit), total });
});

// POST /api/clips/:clipId/comments   body: { text }
exports.addComment = asyncHandler(async (req, res) => {
  const { clipId } = req.params;
  if (!(await Clip.exists({ _id: clipId, status: 'ready' }))) throw httpError(404, 'Clip not found');

  const { text } = req.body || {};
  const comment = await Comment.create({ text, clipId, author: req.user._id });
  await comment.populate('author', 'username avatarUrl');

  res.status(201).json({ comment });
});

// PATCH /api/comments/:id   body: { text }   (author only)
exports.updateComment = asyncHandler(async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw httpError(404, 'Comment not found');
  if (!comment.author.equals(req.user._id)) {
    throw httpError(403, 'You can only edit your own comments');
  }

  const { text } = req.body || {};
  comment.text = text;
  await comment.save(); // missing or empty text fails schema validation -> 400
  await comment.populate('author', 'username avatarUrl');

  res.json({ comment });
});

// DELETE /api/comments/:id   (author or admin)
exports.deleteComment = asyncHandler(async (req, res) => {
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw httpError(404, 'Comment not found');
  if (!comment.author.equals(req.user._id) && req.user.role !== 'admin') {
    throw httpError(403, 'You can only delete your own comments');
  }

  await comment.deleteOne();
  res.json({ message: 'Comment deleted' });
});
