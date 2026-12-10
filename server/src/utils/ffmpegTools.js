const fs = require('node:fs');
const path = require('node:path');
const ffmpeg = require('fluent-ffmpeg');

function resolveFfmpeg(command) {
  if (/[\\/]/.test(command) || path.isAbsolute(command)) return path.resolve(command);
  const executable = process.platform === 'win32' && !path.extname(command) ? `${command}.exe` : command;
  const directories = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const installed = directories.map((directory) => path.resolve(directory.replace(/^"|"$/g, ''), executable))
    .find((candidate) => fs.existsSync(candidate));
  return installed || command;
}

const ffmpegPath = resolveFfmpeg(process.env.FFMPEG_PATH || 'ffmpeg');
const ffprobeName = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
const ffprobePath = path.isAbsolute(ffmpegPath) ? path.join(path.dirname(ffmpegPath), ffprobeName) : ffprobeName;

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

module.exports = { ffmpeg, ffmpegPath };
