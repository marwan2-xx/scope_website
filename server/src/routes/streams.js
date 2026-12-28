const express = require('express');
const router = express.Router();
const { obsEnabled } = require('../config/streaming');
const { listStreams, listLiveCreators, getLiveStream, getOwnLiveStatus, listOwnObsStreams, createStream, getAgoraToken, getObsPlayback, startStream, endStream } = require('../controllers/streamController');
const { protect } = require('../middleware/auth');
const { getActivity, addComment, addReaction } = require('../controllers/liveActivityController');

router.get('/live-creators', listLiveCreators);
router.use(protect);
router.get('/', listStreams);
router.get('/mine/status', getOwnLiveStatus);
if (obsEnabled) router.get('/mine/obs', listOwnObsStreams);
router.get('/:id', getLiveStream);
router.post('/', createStream);
router.get('/:id/token', getAgoraToken);
if (obsEnabled) router.get('/:id/playback', getObsPlayback);
router.post('/:id/start', startStream);
router.post('/:id/end', endStream);
router.get('/:id/activity', getActivity);
router.post('/:id/comments', addComment);
router.post('/:id/reactions', addReaction);

module.exports = router;
