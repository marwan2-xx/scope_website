require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const media = require('../utils/mediaStorage');

async function migrate() {
  if (!media.enabled) throw new Error('Configure Cloudflare R2 before migrating uploads');
  await connectDB();
  const root = path.join(__dirname, '../..');
  for (const directory of ['uploads/raw', 'uploads/media', 'uploads/avatars']) {
    const info = await fs.stat(path.join(root, directory)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!info?.isDirectory()) continue;
    console.log('Uploading ' + directory + '...');
    await media.uploadDirectory('/' + directory, true);
  }
  console.log('Upload migration finished');
}

migrate()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
