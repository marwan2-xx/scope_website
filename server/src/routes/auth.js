const router = require('express').Router();
const multer = require('multer');
const { register, login, logout, me, updateMe, updateAvatar } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const httpError = require('../utils/httpError');

const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0 } }).single('avatar');

router.post('/register', register);
router.post('/login', login);
router.post('/logout', protect, logout);
router.get('/me', protect, me);
router.patch('/me', protect, updateMe);
router.post('/me/avatar', protect, (req, res, next) => {
  avatarUpload(req, res, (error) => next(error?.code === 'LIMIT_FILE_SIZE'
    ? httpError(400, 'Choose an image no larger than 2 MB')
    : error));
}, updateAvatar);

module.exports = router;
