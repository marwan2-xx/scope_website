require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const media = require('../utils/mediaStorage');

async function migrate() {
  if (!media.enabled) throw new Error('Configure OCI Object Storage before migrating uploads');
  const root = path.join(__dirname, '../../uploads');
  for (const name of await fs.readdir(root, { withFileTypes: true })) {
    if (!name.isDirectory() || !['raw', 'media', 'edits', 'avatars'].includes(name.name)) continue;
    console.log('Uploading ' + name.name + '...');
    await media.uploadDirectory('/uploads/' + name.name);
  }
  console.log('Upload migration finished');
}

migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
