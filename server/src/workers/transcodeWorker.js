const { Worker } = require('bullmq');
const path = require('path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const media = require('../utils/mediaStorage');
const Clip = require('../models/Clip');
const { transcodeToHls } = require('../utils/hlsTranscoder');
const { renderEdits } = require('../utils/videoEdits');

const serverRoot = path.join(__dirname, '..', '..');

async function renderClipEdit({ clipId, editRevision }) {
  const filter = { _id: clipId, editRevision, editStatus: 'processing' };
  const clip = await Clip.findOne(filter);
  if (!clip) return;
  const relativeDir = `uploads/edits/${clip.id}/${randomUUID()}`;
  const outDir = path.join(serverRoot, relativeDir);
  let temporary;
  try {
    await media.withSource(clip.originalFile, async (original) => {
      const { cuts, captions, border, muteRanges = [], beepRanges = muteRanges, blurRegions = [] } = clip.videoEdits;
      let inputPath = original;
      if (cuts.length || captions.length || border.size || beepRanges.length || blurRegions.length) {
        temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'scope-edit-'));
        inputPath = await renderEdits(original, temporary, clip.videoEdits);
      }
      await transcodeToHls({ inputPath, outDir });
    });
    await media.uploadDirectory(`/${relativeDir}`);
    const previous = await Clip.findOneAndUpdate(filter, {
      status: 'ready', editStatus: 'ready', errorMessage: '',
      hlsMasterPlaylist: `/${relativeDir}/master.m3u8`,
    });
    if (!previous) await media.deleteDirectory(`/${relativeDir}`);
    // Published versions remain playable for viewers who already loaded their playlists.
  } catch (err) {
    await media.deleteDirectory(`/${relativeDir}`).catch(console.error);
    await Clip.updateOne(filter, { editStatus: 'failed' });
    throw err;
  } finally {
    if (media.enabled) await fs.rm(outDir, { recursive: true, force: true }).catch(console.error);
    if (temporary) await fs.rm(temporary, { recursive: true, force: true }).catch(console.error);
  }
}

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null,
};

let transcodeWorker = null;

try {
  transcodeWorker = new Worker(
    'transcode',
    async (job) => {
      if (job.name === 'render-edit') return renderClipEdit(job.data);
      const { clipId, originalFile } = job.data;
      const clip = await Clip.findById(clipId);
      if (!clip) throw new Error(`Clip ${clipId} not found`);

      const originalVersion = { _id: clip._id, editStatus: { $ne: 'ready' }, hlsMasterPlaylist: { $not: /^\/uploads\/edits\// } };
      const output = `/uploads/media/${clipId}/${randomUUID()}`;
      const outDir = path.join(serverRoot, output.slice(1));

      try {
        const { codec, renditions } = await media.withSource(originalFile, (inputPath) =>
          transcodeToHls({ inputPath, outDir })
        );
        await media.uploadDirectory(output);
        const result = await Clip.updateOne(originalVersion, {
          status: 'ready', hlsMasterPlaylist: `${output}/master.m3u8`, errorMessage: '',
        });
        if (!result.matchedCount) await media.deleteDirectory(output);
        else console.log(`Clip ${clipId} ready (${codec}): ${renditions.map((r) => r.name).join(', ')}`);
      } catch (err) {
        await media.deleteDirectory(output).catch(console.error);
        console.error(`Transcoding failed for clip ${clipId}:`, err);
        await Clip.updateOne(originalVersion, { status: 'failed', errorMessage: String(err.message).slice(0, 500) });
        throw err;
      } finally {
        if (media.enabled) await fs.rm(outDir, { recursive: true, force: true }).catch(console.error);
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

  transcodeWorker.on('error', (err) => {
    console.warn('Redis Worker connection warning (ensure Redis is running on port 6379):', err.message);
  });
} catch (err) {
  console.warn('Could not initialize BullMQ worker:', err.message);
}

module.exports = transcodeWorker;
