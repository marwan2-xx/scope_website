const express = require('express');
const router = express.Router();
const { listStreams, createStream, getAgoraToken, startStream, endStream } = require('../controllers/streamController');
const { protect } = require('../middleware/auth');
const { getActivity, addComment, addReaction } = require('../controllers/liveActivityController');

router.use(protect);
router.get('/', listStreams);
router.post('/', createStream);
router.get('/:id/token', getAgoraToken);
router.post('/:id/start', startStream);
router.post('/:id/end', endStream);
router.get('/:id/activity', getActivity);
router.post('/:id/comments', addComment);
router.post('/:id/reactions', addReaction);

module.exports = router;
