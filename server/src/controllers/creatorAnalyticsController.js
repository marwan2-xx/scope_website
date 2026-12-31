const Clip = require('../models/Clip');
const ClipLike = require('../models/ClipLike');
const Comment = require('../models/Comment');
const asyncHandler = require('../utils/asyncHandler');

const PAGE_SIZE = 12;
const REACTION_TYPES = ['like', 'love', 'fire', 'laugh'];
const emptyTotals = {
  clips: 0, views: 0, reactions: 0, likes: 0, comments: 0, peakViews: 0,
  reactionCounts: Object.fromEntries(REACTION_TYPES.map((type) => [type, 0])),
};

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
    {
      $lookup: {
        from: ClipLike.collection.name,
        localField: '_id',
        foreignField: 'clipId',
        pipeline: [
          { $group: { _id: { $ifNull: ['$type', 'like'] }, count: { $sum: 1 } } },
        ],
        as: 'reactionGroups',
      },
    },
    countRelated(Comment, 'commentCount'),
    { $project: {
      title: 1, game: 1, createdAt: 1,
      views: { $ifNull: ['$views', 0] },
      reactions: { $sum: '$reactionGroups.count' },
      reactionCounts: {
        $arrayToObject: {
          $map: {
            input: '$reactionGroups',
            as: 'r',
            in: { k: '$$r._id', v: '$$r.count' },
          },
        },
      },
      likes: {
        $let: {
          vars: {
            likeGroup: {
              $arrayElemAt: [
                { $filter: { input: '$reactionGroups', as: 'r', cond: { $eq: ['$$r._id', 'like'] } } },
                0,
              ],
            },
          },
          in: { $ifNull: ['$$likeGroup.count', 0] },
        },
      },
      comments: { $ifNull: [{ $arrayElemAt: ['$commentCount.total', 0] }, 0] },
    } },
    { $facet: {
      totals: [
        { $group: {
          _id: null, clips: { $sum: 1 }, views: { $sum: '$views' },
          reactions: { $sum: '$reactions' }, likes: { $sum: '$likes' },
          comments: { $sum: '$comments' }, peakViews: { $max: '$views' },
          love: { $sum: { $ifNull: ['$reactionCounts.love', 0] } },
          fire: { $sum: { $ifNull: ['$reactionCounts.fire', 0] } },
          laugh: { $sum: { $ifNull: ['$reactionCounts.laugh', 0] } },
        } },
        { $project: {
          _id: 0, clips: 1, views: 1, reactions: 1, likes: 1, comments: 1, peakViews: 1,
          reactionCounts: { like: '$likes', love: '$love', fire: '$fire', laugh: '$laugh' },
        } },
      ],
      clips: [{ $sort: sort }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }],
    } },
  ]);

  const totals = data.totals[0] || emptyTotals;
  res.json({ totals, clips: data.clips, page, pages: Math.ceil(totals.clips / PAGE_SIZE) });
});
