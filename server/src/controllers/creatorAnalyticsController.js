const Clip = require('../models/Clip');
const ClipLike = require('../models/ClipLike');
const Comment = require('../models/Comment');
const asyncHandler = require('../utils/asyncHandler');

const PAGE_SIZE = 12;
const emptyTotals = { clips: 0, views: 0, likes: 0, comments: 0, peakViews: 0 };

const countRelated = (model, field, filters = []) => ({
  $lookup: {
    from: model.collection.name,
    localField: '_id',
    foreignField: 'clipId',
    pipeline: [...filters, { $count: 'total' }],
    as: field,
  },
});

exports.getCreatorAnalytics = asyncHandler(async (req, res) => {
  const requestedPage = Number(req.query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000
    ? requestedPage : 1;
  const sort = req.query.sort === 'newest' ? { createdAt: -1, _id: -1 } : { views: -1, createdAt: -1, _id: -1 };

  const [data] = await Clip.aggregate([
    { $match: { uploader: req.user._id, status: 'ready' } },
    countRelated(ClipLike, 'likeCount', [{ $match: { type: { $in: ['like', null] } } }]),
    countRelated(Comment, 'commentCount'),
    { $project: {
      title: 1, game: 1, createdAt: 1,
      views: { $ifNull: ['$views', 0] },
      likes: { $ifNull: [{ $arrayElemAt: ['$likeCount.total', 0] }, 0] },
      comments: { $ifNull: [{ $arrayElemAt: ['$commentCount.total', 0] }, 0] },
    } },
    { $facet: {
      totals: [{ $group: {
        _id: null, clips: { $sum: 1 }, views: { $sum: '$views' },
        likes: { $sum: '$likes' }, comments: { $sum: '$comments' }, peakViews: { $max: '$views' },
      } }, { $project: { _id: 0 } }],
      clips: [{ $sort: sort }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }],
    } },
  ]);

  const totals = data.totals[0] || emptyTotals;
  res.json({ totals, clips: data.clips, page, pages: Math.ceil(totals.clips / PAGE_SIZE) });
});
