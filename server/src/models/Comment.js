const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    text: { type: String, required: [true, 'Comment text is required'], trim: true, maxlength: 500 },
    clipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clip', required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

commentSchema.index({ clipId: 1, createdAt: -1 });

module.exports = mongoose.model('Comment', commentSchema);