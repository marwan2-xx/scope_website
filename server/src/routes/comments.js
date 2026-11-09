const router = require('express').Router();
const { protect } = require('../middleware/auth');
const c = require('../controllers/commentController');

router.patch('/:id', protect, c.updateComment);
router.delete('/:id', protect, c.deleteComment);

module.exports = router;