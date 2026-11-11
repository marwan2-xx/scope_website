const { Worker } = require('bullmq');
const path = require('path');
const fs = require('fs/promises');
const ffmpeg = require('fluent-ffmpeg');
const Clip = require('../models/Clip');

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

    const mediaDir = path.join(__dirname, '..', '..', 'uploads', 'media', clipId.toString());
    await fs.mkdir(mediaDir, { recursive: true });

    const inputPath = path.join(__dirname, '..', '..', originalFile.replace(/^\//, ''));
    const playlistPath = path.join(mediaDir, 'playlist.m3u8');
    const segmentPattern = path.join(mediaDir, 'segment_%03d.ts');

    const runFFmpeg = (codec) => {
      return new Promise((resolve, reject) => {
        const preset = codec === 'libx264' ? 'fast' : 'medium';
        ffmpeg(inputPath)
          .outputOptions([
            `-c:v ${codec}`,
            '-b:v 2M',
            `-preset ${preset}`,
            '-g 48',
            '-sc_threshold 0',
            '-hls_time 4',
            '-hls_list_size 0',
            `-hls_segment_filename ${segmentPattern}`,
          ])
          .output(playlistPath)
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .run();
      });
    };

    try {
      try {
        console.log(`Trying NVENC (h264_nvenc) transcoding for clip ${clipId}...`);
        await runFFmpeg('h264_nvenc');
      } catch (nvencErr) {
        console.warn('NVENC failed:', nvencErr.message);
        try {
          console.log(`Trying QuickSync (h264_qsv) transcoding for clip ${clipId}...`);
          await runFFmpeg('h264_qsv');
        } catch (qsvErr) {
          console.warn('QuickSync failed, falling back to libx264:', qsvErr.message);
          await runFFmpeg('libx264');
        }
      }

      clip.status = 'ready';
      clip.hlsMasterPlaylist = `/uploads/media/${clipId}/playlist.m3u8`;
      clip.errorMessage = '';
      await clip.save();
    } catch (err) {
      console.error(`Transcoding failed for clip ${clipId}:`, err);
      clip.status = 'failed';
      clip.errorMessage = err.message;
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
  console.error(`Job ${job.id} (clip ${job.data.clipId}) failed:`, err.message);
});

module.exports = transcodeWorker;
