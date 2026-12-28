const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: 30,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    avatarUrl: { type: String, default: '' },
    clipSort: { type: String, enum: ['newest', 'popular', 'oldest'], default: 'newest' },
    preferredGame: { type: String, trim: true, maxlength: 100, default: '' },
    preferredGames: { type: [String], default: undefined },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
