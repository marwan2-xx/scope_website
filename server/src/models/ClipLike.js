const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  _id: String,
  type: { type: String, enum: ['like', 'love', 'fire', 'laugh'], default: 'like' },
  clipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clip', required: true, index: true },
}, { versionKey: false });

module.exports = mongoose.model('ClipLike', schema);
