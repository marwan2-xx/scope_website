require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Clip = require('./models/Clip');
const Comment = require('./models/Comment');

(async () => {
  await connectDB();
  const user = await User.create({ username: 'marwan', email: 'test@scope.com', passwordHash: 'dummy' });
  const clip = await Clip.create({ title: 'Insane 1v5 clutch', game: 'Valorant', uploader: user._id });
  await Comment.create({ text: 'Nice!', clipId: clip._id, author: user._id });

  console.log(await Clip.findById(clip._id).populate('uploader', 'username email'));
  console.log(await Comment.find({ clipId: clip._id }).populate('author', 'username'));

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
})();