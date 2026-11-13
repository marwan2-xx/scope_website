const { Worker } = require('bullmq');
const path = require('path');
const Clip = require('../models/Clip');
const { transcodeToHls } = require('../utils/hlsTranscoder');

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
};

const transcodeWorker = new Worker(
  'transcode',
  async (job) => {
    const { clipId, originalFile } = job.data;
    const clip = await Clip.findById(clipId);
    if (!clip) throw new Error(`Clip ${clipId} not found`);

    clip.status = 'processing';
    await clip.save();

    const serverRoot = path.join(__dirname, '..', '..');
    const inputPath = path.join(serverRoot, originalFile.replace(/^\//, ''));
    const outDir = path.join(serverRoot, 'uploads', 'media', clipId.toString());

    try {
      const { codec, renditions } = await transcodeToHls({ inputPath, outDir });
      console.log(`Clip ${clipId} ready (${codec}): ${renditions.map((r) => r.name).join(', ')}`);
      clip.status = 'ready';
      clip.hlsMasterPlaylist = `/uploads/media/${clipId}/master.m3u8`;
      clip.errorMessage = '';
      await clip.save();
    } catch (err) {
      console.error(`Transcoding failed for clip ${clipId}:`, err);
      clip.status = 'failed';
      clip.errorMessage = String(err.message).slice(0, 500);
      await clip.save();
      throw err;
    }
  },
  { connection }
);

transcodeWorker.on('completed', (job) => {
  console.log(`Job ${job.id} (clip ${job.data.clipId}) transcoded successfully`);
});

transcodeWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} (clip ${job?.data?.clipId}) failed:`, err.message);
});

module.exports = transcodeWorker;