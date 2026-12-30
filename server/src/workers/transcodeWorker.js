const { Worker } = require('bullmq');
const path = require('path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const media = require('../utils/mediaStorage');
const Clip = require('../models/Clip');
const redisConnection = require('../config/redis');
const { transcodeToHls } = require('../utils/hlsTranscoder');
const generateClipThumbnail = require('../utils/clipThumbnail');
const { renderEdits, hasVideoEdits } = require('../utils/videoEdits');

const serverRoot = path.join(__dirname, '..', '..');

async function deleteSupersededSource(clip) {
  if (!clip.supersededSource) return;
  await media.deleteFile(clip.supersededSource);
  await Clip.updateOne(
    { _id: clip._id, supersededSource: clip.supersededSource },
    { $unset: { supersededSource: 1 } }
  );
}

async function renderClipEdit({ clipId, editRevision }) {
  const filter = { _id: clipId, editRevision, editStatus: 'processing' };
  const clip = await Clip.findById(clipId).select('+supersededSource');
  if (!clip) return;
  await deleteSupersededSource(clip);
  if (clip.editRevision !== editRevision || clip.editStatus !== 'processing') return;
  const version = randomUUID();
  const relativeDir = `uploads/media/${clip.id}/${version}`;
  const outDir = path.join(serverRoot, relativeDir);
  let temporary;
  let replacement;
  let published;
  try {
    await media.withSource(clip.originalFile, async (original) => {
      let inputPath = original;
      if (hasVideoEdits(clip.videoEdits)) {
        temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'scope-edit-'));
        inputPath = await renderEdits(original, temporary, clip.videoEdits);
      }
      await transcodeToHls({ inputPath, outDir });
      await generateClipThumbnail(inputPath, path.join(outDir, 'thumbnail.jpg'));
      if (temporary) {
        replacement = `/uploads/raw/${clip.id}-${version}.mp4`;
        const destination = path.join(serverRoot, replacement.slice(1));
        if (media.enabled) await media.uploadFile(replacement, inputPath);
        else {
          await fs.mkdir(path.dirname(destination), { recursive: true });
          await fs.copyFile(inputPath, destination);
        }
      }
    });
    await media.uploadDirectory(`/${relativeDir}`);
    published = await Clip.findOneAndUpdate({ ...filter, originalFile: clip.originalFile }, {
      $set: {
        status: 'ready', editStatus: 'ready', errorMessage: '',
        hlsMasterPlaylist: `/${relativeDir}/master.m3u8`,
        thumbnailUrl: `/${relativeDir}/thumbnail.jpg`,
        ...(replacement && { originalFile: replacement, supersededSource: clip.originalFile }),
      },
      ...(replacement && { $unset: { videoEdits: 1 } }),
    }, { returnDocument: 'after' }).select('+supersededSource');
  } catch (err) {
    // Check the stored version before removing assets if the database write had an uncertain outcome.
    const current = await Clip.findById(clipId);
    if (current?.hlsMasterPlaylist !== `/${relativeDir}/master.m3u8`) {
      await media.deleteDirectory(`/${relativeDir}`).catch(console.error);
      if (replacement) await media.deleteFile(replacement).catch(console.error);
      await Clip.updateOne(filter, { editStatus: 'failed' });
    }
    throw err;
  } finally {
    if (media.enabled) await fs.rm(outDir, { recursive: true, force: true }).catch(console.error);
    if (temporary) await fs.rm(temporary, { recursive: true, force: true }).catch(console.error);
  }
  if (!published) {
    await Promise.all([
      media.deleteDirectory(`/${relativeDir}`),
      replacement && media.deleteFile(replacement),
    ]);
    return;
  }
  await deleteSupersededSource(published);
}

let transcodeWorker = null;
const isRemoteRedis = Boolean(process.env.REDIS_URL);
try {
  transcodeWorker = new Worker(
    'transcode',
    async (job) => {
      if (job.name === 'render-edit') return renderClipEdit(job.data);
      const { clipId, originalFile } = job.data;
      const clip = await Clip.findById(clipId);
      if (!clip) throw new Error(`Clip ${clipId} not found`);

      const originalVersion = {
        _id: clip._id,
        originalFile,
        status: { $ne: 'ready' },
        editStatus: { $nin: ['processing', 'ready'] },
      };
      const output = `/uploads/media/${clipId}/${randomUUID()}`;
      const outDir = path.join(serverRoot, output.slice(1));

      try {
        const { codec, renditions } = await media.withSource(originalFile, async (inputPath) => {
          const playback = await transcodeToHls({ inputPath, outDir });
          await generateClipThumbnail(inputPath, path.join(outDir, 'thumbnail.jpg'));
          return playback;
        });
        await media.uploadDirectory(output);
        const result = await Clip.updateOne(originalVersion, {
          status: 'ready', hlsMasterPlaylist: `${output}/master.m3u8`, errorMessage: '',
          thumbnailUrl: `${output}/thumbnail.jpg`,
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
    {
      connection: redisConnection(),
      concurrency: 1,
      drainDelay: isRemoteRedis ? 300 : 5,
      lockDuration: isRemoteRedis ? 300_000 : 30_000,
      ...(isRemoteRedis && {
        stalledInterval: 600_000,
      }),
    }
  );

  transcodeWorker.on('completed', (job) => {
    console.log(`Job ${job.id} (clip ${job.data.clipId}) transcoded successfully`);
  });

  transcodeWorker.on('failed', (job, err) => {
    console.error(`Job ${job?.id} (clip ${job?.data?.clipId}) failed:`, err.message);
  });

  transcodeWorker.on('error', (err) => {
    console.warn('Redis worker connection warning:', err.message);
  });
} catch (err) {
  console.warn('Could not initialize BullMQ worker:', err.message);
}

module.exports = transcodeWorker;
