const router = require('express').Router();
const upload = require('../middleware/upload');
const { protect, restrictTo } = require('../middleware/auth');
const c = require('../controllers/clipController');
const cc = require('../controllers/commentController');
const likes = require('../controllers/clipLikeController');
const { getCreatorAnalytics } = require('../controllers/creatorAnalyticsController');

router.get('/', c.getClips);
router.get('/mine', protect, c.getMyClips);
router.get('/mine/analytics', protect, getCreatorAnalytics);
router.get('/moderation', protect, restrictTo('admin'), c.getModerationClips);
router.get('/:id', (req, res, next) => req.headers.authorization ? protect(req, res, next) : next(), c.getClip);
router.post('/:id/views', c.recordView);
router.post('/:id/editor-source', protect, c.prepareEditorSource);
router.get('/:id/likes', (req, res, next) => req.headers.authorization ? protect(req, res, next) : next(), likes.getLikes);
router.patch('/:id/likes', protect, likes.setLike);
router.get('/:id/reactions', (req, res, next) => req.headers.authorization ? protect(req, res, next) : next(), likes.getReactions);
router.patch('/:id/reactions', protect, likes.setReaction);

router.post('/', protect, upload.single('video'), c.createClip);
router.patch('/:id', protect, c.updateClip);
router.delete('/:id', protect, c.deleteClip);
router.post('/upload-url', protect, c.createUploadUrl);
router.post('/direct', protect, c.createDirectClip);
router.get('/:clipId/comments', cc.getComments);
router.post('/:clipId/comments', protect, cc.addComment);

module.exports = router;
