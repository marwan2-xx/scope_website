const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { ffmpegPath } = require('./ffmpegTools');

const run = promisify(execFile);

async function generateClipThumbnail(input, output) {
  await run(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-threads', '1', '-i', input, '-map', '0:v:0', '-frames:v', '1',
    '-vf', 'scale=320:180:force_original_aspect_ratio=decrease:force_divisible_by=2',
    '-an', '-threads', '1', '-q:v', '6', '-update', '1', output,
  ], { timeout: 30_000, windowsHide: true });
}

module.exports = generateClipThumbnail;
