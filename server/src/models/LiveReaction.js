const mongoose = require('mongoose');

const liveReactionSchema = new mongoose.Schema(
  {
    streamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stream', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['like', 'love', 'fire', 'laugh'], required: true },
  },
  { timestamps: true }
);

liveReactionSchema.index({ streamId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('LiveReaction', liveReactionSchema);
