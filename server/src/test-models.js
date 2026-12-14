const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const User = require('./models/User');
const Clip = require('./models/Clip');
const Comment = require('./models/Comment');

async function smokeTest() {
  const uri = process.env.MONGO_TEST_URI;
  if (!uri) throw new Error('Set MONGO_TEST_URI to a test MongoDB database before running this script.');
  let user, clip, comment;
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    user = await User.create({
      username: 'Scope smoke test',
      email: `scope-test-${randomUUID()}@example.test`,
      passwordHash: 'test-only',
    });
    clip = await Clip.create({ title: 'Scope smoke test', game: 'Valorant', uploader: user._id });
    comment = await Comment.create({ text: 'Test comment', clipId: clip._id, author: user._id });
    const stored = await Clip.findById(clip._id).populate('uploader', 'username');
    assert.equal(stored.uploader.id, user.id);
    assert.equal((await Comment.findById(comment._id)).clipId.toString(), clip.id);
    console.log('Model relationship checks passed.');
  } finally {
    try {
      if (comment) await comment.deleteOne();
      if (clip) await clip.deleteOne();
      if (user) await user.deleteOne();
    } finally {
      await mongoose.disconnect();
    }
  }
}

smokeTest().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
