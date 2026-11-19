const router = require('express').Router();
const upload = require('../middleware/upload');
const { protect } = require('../middleware/auth');
const c = require('../controllers/clipController');
const cc = require('../controllers/commentController');

router.get('/', c.getClips);
router.get('/mine', protect, c.getMyClips);
router.get('/:id', c.getClip);
router.post('/:id/views', c.recordView);
router.post('/', protect, upload.single('video'), c.createClip);
router.patch('/:id', protect, c.updateClip);
router.delete('/:id', protect, c.deleteClip);

router.get('/:clipId/comments', cc.getComments);
router.post('/:clipId/comments', protect, cc.addComment);

module.exports = router;
