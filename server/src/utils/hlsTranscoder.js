const path = require('path');
const fs = require('fs/promises');
const { ffmpeg } = require('./ffmpegTools');

// Quality ladder. Only rungs that are NOT taller than the source are produced (no upscaling).
const LADDER = [
  { name: '360p', height: 360, videoKbps: 800, audioKbps: 96 },
  { name: '480p', height: 480, videoKbps: 1400, audioKbps: 128 },
  { name: '720p', height: 720, videoKbps: 2800, audioKbps: 128 },
  { name: '1080p', height: 1080, videoKbps: 5000, audioKbps: 192 },
];

// Tried in this order for the first rendition; the one that works is reused for the rest.
const CODECS = ['h264_nvenc', 'h264_qsv', 'libx264'];

const probe = (file) =>
  new Promise((resolve, reject) =>
    ffmpeg.ffprobe(file, (err, data) => (err ? reject(err) : resolve(data)))
  );

async function getSourceInfo(inputPath) {
  try {
    const data = await probe(inputPath);
    const video = data.streams.find((s) => s.codec_type === 'video');
    if (!video) throw new Error('No video stream found in the uploaded file');
    return {
      width: video.width || 1920,
      height: video.height || 1080,
      hasAudio: data.streams.some((s) => s.codec_type === 'audio'),
    };
  } catch (err) {
    console.warn('ffprobe failed or not found, falling back to default 1080p source info:', err.message);
    return { width: 1920, height: 1080, hasAudio: true };
  }
}

function pickRungs(sourceHeight) {
  const rungs = LADDER.filter((r) => r.height <= sourceHeight);
  // source smaller than 360p: keep a single rendition at its own size
  if (rungs.length === 0) {
    return [{ name: `${sourceHeight}p`, height: sourceHeight, videoKbps: 600, audioKbps: 96 }];
  }
  return rungs;
}

function encodeRendition({ inputPath, dir, rung, codec, hasAudio }) {
  const args = [
    '-vf', `scale=-2:${rung.height}`,
    '-c:v', codec,
    '-b:v', `${rung.videoKbps}k`,
    '-maxrate', `${Math.round(rung.videoKbps * 1.1)}k`,
    '-bufsize', `${rung.videoKbps * 2}k`,
    '-pix_fmt', 'yuv420p',
    '-sc_threshold', '0',
    // keyframes at the same timestamps in every rendition, so the player can switch cleanly
    '-force_key_frames', 'expr:gte(t,n_forced*2)',
  ];
  if (codec === 'libx264') args.push('-preset', 'veryfast');
  if (codec === 'h264_nvenc') args.push('-forced-idr', '1');
  if (hasAudio) args.push('-c:a', 'aac', '-b:a', `${rung.audioKbps}k`, '-ac', '2');
  else args.push('-an');
  args.push(
    '-f', 'hls',
    '-hls_time', '4',
    '-hls_playlist_type', 'vod',
    '-hls_list_size', '0',
    '-hls_flags', 'independent_segments',
    '-hls_segment_filename', path.join(dir, 'seg_%03d.ts')
  );

  return new Promise((resolve, reject) => {
    // several arguments -> fluent-ffmpeg passes each one as-is (safe for paths with spaces)
    ffmpeg(inputPath)
      .outputOptions(...args)
      .output(path.join(dir, 'index.m3u8'))
      .on('end', resolve)
      .on('error', reject)
      .run();
  });
}

/**
 * Creates  <outDir>/master.m3u8  plus one folder per quality (360p/, 720p/ ...).
 * Returns { codec, renditions: [{ name, width, height }] }.
 */
async function transcodeToHls({ inputPath, outDir }) {
  const src = await getSourceInfo(inputPath);
  const rungs = pickRungs(src.height);

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  let codec = null;
  const renditions = [];

  for (const rung of rungs) {
    const dir = path.join(outDir, rung.name);
    const candidates = codec ? [...new Set([codec, 'libx264'])] : CODECS;
    let done = false;
    let lastErr;

    for (const c of candidates) {
      try {
        await fs.rm(dir, { recursive: true, force: true });
        await fs.mkdir(dir, { recursive: true });
        console.log(`Encoding ${rung.name} with ${c}...`);
        await encodeRendition({ inputPath, dir, rung, codec: c, hasAudio: src.hasAudio });
        codec = c;
        done = true;
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`${c} failed for ${rung.name}: ${err.message.split('\n')[0]}`);
      }
    }
    if (!done) throw lastErr;

    const width = Math.round((src.width * rung.height) / src.height / 2) * 2;
    renditions.push({ ...rung, width });
  }

  // master playlist: this is what the player loads, and what lists the available qualities
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS'];
  for (const r of renditions) {
    const bandwidth = (r.videoKbps + (src.hasAudio ? r.audioKbps : 0)) * 1000;
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${r.width}x${r.height}`);
    lines.push(`${r.name}/index.m3u8`);
  }
  await fs.writeFile(path.join(outDir, 'master.m3u8'), lines.join('\n') + '\n');

  return { codec, renditions };
}

module.exports = { transcodeToHls };
