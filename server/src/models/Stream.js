const mongoose = require('mongoose');

const streamSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 100 },
    streamerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    agoraChannelName: { type: String, required: true, unique: true, trim: true, maxlength: 64 },
    status: { type: String, enum: ['created', 'live', 'ended'], default: 'created' },
    startedAt: { type: Date },
    endedAt: { type: Date },
  },
  { timestamps: true }
);

streamSchema.index({ status: 1, startedAt: -1 });

module.exports = mongoose.model('Stream', streamSchema);
