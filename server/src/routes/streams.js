const express = require('express');
const router = express.Router();
const { getAgoraToken } = require('../controllers/streamController');
const { protect } = require('../middleware/auth');

router.get('/token', protect, getAgoraToken);

module.exports = router;
