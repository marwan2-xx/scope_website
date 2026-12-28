const mongoose = require('mongoose');

const clipSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 1000 },
    game: { type: String, default: '', trim: true },
    originalFile: { type: String, default: '' },
    thumbnailUrl: { type: String, default: '' },
    supersededSource: { type: String, select: false },
    hlsMasterPlaylist: { type: String, default: '' },
    status: { type: String, enum: ['draft', 'processing', 'ready', 'failed'], default: 'processing' },
    errorMessage: { type: String, default: '' },
    videoEdits: { type: mongoose.Schema.Types.Mixed },
    editRevision: String,
    editStatus: { type: String, enum: ['processing', 'ready', 'failed'] },
    views: { type: Number, default: 0, min: 0 },
    uploader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

clipSchema.index({ createdAt: -1 });
clipSchema.index({ uploader: 1, status: 1 });
clipSchema.index({ title: 'text', game: 'text' });

module.exports = mongoose.model('Clip', clipSchema);
