const path = require('node:path');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { ffmpeg, ffmpegPath } = require('./ffmpegTools');
const httpError = require('./httpError');

const probe = promisify(ffmpeg.ffprobe);

async function readSource(file) {
  const data = await probe(file);
  const video = data.streams.find((stream) => stream.codec_type === 'video');
  const duration = Number(video?.duration || data.format.duration);
  if (!video || !Number.isFinite(duration) || duration <= 0) {
    throw httpError(400, 'The uploaded video has no readable duration');
  }
  return { duration, audio: data.streams.some((stream) => stream.codec_type === 'audio') };
}

function normalizeEdits(edits, duration) {
  const invalid = (message) => { throw httpError(400, message); };
  if (!edits || !Array.isArray(edits.cuts) || !Array.isArray(edits.captions) ||
      edits.cuts.length > 20 || edits.captions.length > 50) {
    invalid('Use at most 20 cuts and 50 captions');
  }
  const beepRanges = edits.beepRanges ?? edits.muteRanges ?? [];
  const { beepVolume = 18 } = edits;
  if (!Number.isInteger(beepVolume) || beepVolume < 0 || beepVolume > 100) {
    invalid('Beep volume must be between 0 and 100 percent');
  }
  if (!Array.isArray(beepRanges) || beepRanges.length > 50) {
    invalid('Use at most 50 audio beep ranges');
  }
  const blurRegions = edits.blurRegions === undefined ? [] : edits.blurRegions;
  if (!Array.isArray(blurRegions) || blurRegions.length > 12) invalid('Use at most 12 blur regions');
  const range = (item) => {
    const { start, end } = item || {};
    const boundedEnd = Math.min(end, duration);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > duration + 0.05 || boundedEnd - start < 0.05) {
      invalid('Each range must be within the original video and at least 0.05 seconds long');
    }
    return { start, end: boundedEnd };
  };
  const cuts = edits.cuts.map(range).sort((a, b) => a.start - b.start);
  if (cuts.some((cut, index) => index > 0 && cut.start < cuts[index - 1].end)) {
    invalid('Cut ranges cannot overlap');
  }
  const captions = edits.captions.map((item) => {
    const timing = range(item);
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text || text.length > 200 || text.includes('\0')) invalid('Captions must contain 1–200 characters');
    return { ...timing, text };
  }).sort((a, b) => a.start - b.start);
  if (captions.some((caption, index) => index > 0 && caption.start < captions[index - 1].end)) {
    invalid('Caption ranges cannot overlap');
  }
  const { size, color } = edits.border || {};
  if (!Number.isInteger(size) || size < 0 || size > 20 || typeof color !== 'string' || !/^#[\da-f]{6}$/i.test(color)) {
    invalid('Choose a valid border color and a thickness from 0 to 20 percent');
  }
  if (remainingRanges(cuts, duration).reduce((total, { start, end }) => total + end - start, 0) < Math.min(0.1, duration)) {
    invalid('Leave at least 0.1 seconds of video');
  }
  return {
    cuts, captions, border: { size, color: size ? color.toLowerCase() : '#000000' },
    ...(beepRanges.length ? { beepRanges: beepRanges.map(range) } : {}),
    ...(beepVolume !== 18 ? { beepVolume } : {}),
    ...(blurRegions.length ? { blurRegions: blurRegions.map((region) => {
      const timing = range(region);
      const { x, y, width, height } = region;
      if (![x, y, width, height].every(Number.isInteger) ||
        x < 0 || y < 0 || width < 2 || height < 2 || x + width > 100 || y + height > 100) {
        invalid('Keep each blur box within the video');
      }
      return { ...timing, x, y, width, height };
    }) } : {}),
  };
}

function remainingRanges(cuts, duration) {
  const ranges = [];
  let start = 0;
  for (const cut of cuts) {
    if (cut.start > start) ranges.push({ start, end: cut.start });
    start = cut.end;
  }
  if (start < duration) ranges.push({ start, end: duration });
  return ranges;
}

function runFfmpeg(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { cwd, windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`Video render failed: ${stderr}`)));
  });
}

async function renderEdits(input, directory, edits) {
  const { duration, audio: hasSourceAudio } = await readSource(input);
  const { cuts, captions, border, beepRanges = [], beepVolume = 18, blurRegions = [] } = normalizeEdits(edits, duration);
  const audio = hasSourceAudio || beepRanges.length > 0;
  const ranges = remainingRanges(cuts, duration);
  const graph = ['[0:v]setpts=PTS-STARTPTS,scale=ceil(iw/2)*2:ceil(ih/2)*2[base0]'];
  for (const [index, { start, end, x, y, width, height }] of blurRegions.entries()) {
    graph.push(
      `[base${index}]split[keep${index}][crop${index}]`,
      `[crop${index}]crop=w=max(2\\,trunc(iw*${width}/200)*2):h=max(2\\,trunc(ih*${height}/200)*2):x=trunc(iw*${x}/200)*2:y=trunc(ih*${y}/200)*2,gblur=sigma=18[blur${index}]`,
      `[keep${index}][blur${index}]overlay=x=trunc(W*${x}/200)*2:y=trunc(H*${y}/200)*2:enable='gte(t,${start})*lt(t,${end})'[base${index + 1}]`
    );
  }
  const video = [];
  if (border.size) {
    video.push(`drawbox=x=0:y=0:w=iw:h=ih:color=0x${border.color.slice(1)}:t=min(iw\\,ih)*${border.size / 100}`);
  }
  const font = process.env.CAPTION_FONT_PATH || (process.platform === 'win32'
    ? path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', 'arial.ttf')
    : null);
  if (captions.length && font) await fs.copyFile(font, path.join(directory, 'caption-font.ttf'));
  for (const [index, caption] of captions.entries()) {
    const filename = `caption-${index}.txt`;
    await fs.writeFile(path.join(directory, filename), caption.text);
    const fontOption = font ? ':fontfile=caption-font.ttf' : '';
    video.push(`drawtext=textfile=${filename}${fontOption}:expansion=none:fontcolor=white:fontsize=min(h/18\\,w/${Math.max(18, [...caption.text].length)}):box=1:boxcolor=black@0.75:boxborderw=6:x=(w-tw)/2:y=h-th-h*0.10:enable='gte(t,${caption.start})*lt(t,${caption.end})'`);
  }

  graph.push(`[base${blurRegions.length}]${video.join(',') || 'null'}[source]`);
  if (ranges.length > 1) {
    graph.push(`[source]split=${ranges.length}${ranges.map((_, i) => `[vsrc${i}]`).join('')}`);
  }
  if (audio) {
    const outputs = ranges.map((_, i) => `[asrc${i}]`).join('');
    const split = ranges.length > 1 ? `,asplit=${ranges.length}` : '';
    const censored = beepRanges.map(({ start, end }) => `gte(t,${start})*lt(t,${end})`).join('+');
    // Evaluate every sample on the source timeline before cutting or joining segments.
    const censor = censored ? `,aeval=exprs='if(${censored},${beepVolume / 100}*sin(2*PI*1000*t),val(ch))':channel_layout=same` : '';
    const source = hasSourceAudio ? '[0:a]aresample=async=1:first_pts=0,apad' : 'anullsrc=r=48000:cl=stereo';
    graph.push(`${source}${censor}${split}${outputs}`);
  }
  ranges.forEach(({ start, end }, i) => {
    const source = ranges.length > 1 ? `vsrc${i}` : 'source';
    graph.push(`[${source}]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[v${i}]`);
    if (audio) graph.push(`[asrc${i}]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS[a${i}]`);
  });
  const segments = ranges.map((_, i) => `[v${i}]${audio ? `[a${i}]` : ''}`).join('');
  graph.push(`${segments}concat=n=${ranges.length}:v=1:a=${Number(audio)}[video]${audio ? '[audio]' : ''}`);
  const output = path.join(directory, 'edited.mp4');
  await runFfmpeg([
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', input, '-filter_complex', graph.join(';'),
    '-map', '[video]', ...(audio ? ['-map', '[audio]', '-c:a', 'aac', '-shortest'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', output,
  ], directory);
  return output;
}

function hasVideoEdits(edits) {
  return Boolean(edits && (
    edits.cuts?.length || edits.captions?.length || edits.border?.size ||
    (edits.beepRanges ?? edits.muteRanges)?.length || edits.blurRegions?.length
  ));
}

module.exports = { readSource, normalizeEdits, renderEdits, hasVideoEdits };
