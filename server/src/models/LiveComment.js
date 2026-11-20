const mongoose = require('mongoose');

const liveCommentSchema = new mongoose.Schema(
  {
    streamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stream', required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: [true, 'Comment text is required'], trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

liveCommentSchema.index({ streamId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('LiveComment', liveCommentSchema);
