require('dotenv').config({ quiet: true });
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Clip = require('../models/Clip');
const media = require('../utils/mediaStorage');
const generateClipThumbnail = require('../utils/clipThumbnail');

const root = path.resolve(__dirname, '../..');
const missingThumbnail = { status: 'ready', thumbnailUrl: { $in: ['', null] } };

async function withAsset(url, read) {
  if (!/^\/uploads\/(?:media|raw)(?:\/[a-zA-Z0-9_-]+)+\.(?:mp4|m3u8|ts)$/.test(url)) {
    throw new Error('Invalid clip asset path');
  }
  const local = path.join(root, url.slice(1));
  const exists = await fs.stat(local).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  return exists?.isFile() ? read(local) : media.withSource(url, read);
}

async function firstPlaylistEntry(url) {
  const playlist = await withAsset(url, (file) => fs.readFile(file, 'utf8'));
  const entry = playlist.split(/\r?\n/).map((line) => line.trim())
    .find((line) => /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(?:m3u8|ts)$/.test(line));
  if (!entry) throw new Error('Published playlist has no usable media');
  return path.posix.join(path.posix.dirname(url), entry);
}

async function backfill(clip) {
  let source = clip.originalFile;
  if (clip.hlsMasterPlaylist) {
    // Use the first segment of the posted edit so the thumbnail reflects published content.
    source = await firstPlaylistEntry(clip.hlsMasterPlaylist);
    if (source.endsWith('.m3u8')) source = await firstPlaylistEntry(source);
    if (!source.endsWith('.ts')) throw new Error('Published playlist has no video segment');
  }
  const thumbnailUrl = `/uploads/media/${clip.id}/thumbnail-${randomUUID()}.jpg`;
  const output = path.join(root, thumbnailUrl.slice(1));
  await fs.mkdir(path.dirname(output), { recursive: true });
  try {
    await withAsset(source, (input) => generateClipThumbnail(input, output));
    await media.uploadFile(thumbnailUrl, output);
    const updated = await Clip.updateOne(
      { _id: clip._id, ...missingThumbnail, hlsMasterPlaylist: clip.hlsMasterPlaylist, originalFile: clip.originalFile },
      { $set: { thumbnailUrl } }
    );
    if (!updated.matchedCount) await media.deleteFile(thumbnailUrl);
    return updated.matchedCount;
  } finally {
    if (media.enabled) await fs.rm(output, { force: true });
  }
}

async function main() {
  await connectDB();
  let completed = 0;
  for await (const clip of Clip.find(missingThumbnail).cursor()) {
    try {
      completed += await backfill(clip);
    } catch (error) {
      console.error(`Thumbnail failed for ${clip.id}:`, error.name);
      process.exitCode = 1;
    }
  }
  console.log(`Generated ${completed} clip thumbnails`);
}

main().catch((error) => {
  console.error('Thumbnail backfill failed:', error.name);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
