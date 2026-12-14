const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { existsSync, mkdirSync } = require('node:fs');
const { rm } = require('node:fs/promises');
const path = require('node:path');
const NodeMediaServer = require('node-media-server');
const Stream = require('../models/Stream');
const { ffmpegPath } = require('./ffmpegTools');

const region = 'local';
const root = path.join(__dirname, '../../.obs-media');
const streams = new Map();
const keys = new Map();

function credentials(streamKey) {
  const port = Number(process.env.RTMP_PORT || 1935);
  return { server: `rtmp://localhost:${port}/live`, streamKey };
}

function register(id, key, live = false) {
  id = String(id);
  const entry = { key, live };
  streams.set(id, entry);
  keys.set(`/live/${key}`, entry);
}

function revoke(id) {
  const entry = streams.get(String(id));
  if (!entry) return;
  streams.delete(String(id));
  keys.delete(`/live/${entry.key}`);
  entry.publisher?.socket.destroy();
  entry.packager?.kill();
}

function directory(id) {
  const entry = streams.get(String(id));
  return entry?.packager && existsSync(path.join(entry.directory, 'index.m3u8'))
    ? entry.directory
    : null;
}

function readyIds() {
  return [...streams.keys()].filter(playbackDirectory);
}

function allowPlayback(id) {
  const entry = streams.get(String(id));
  if (entry) entry.live = true;
}

function playbackDirectory(id) {
  return streams.get(String(id))?.live ? directory(id) : null;
}

async function start() {
  const pending = await Stream.find({ source: 'obs', ingressRegion: region, status: { $in: ['created', 'live'] } })
    .select('+ingressKey');
  for (const stream of pending) {
    if (stream.ingressKey) register(stream.id, stream.ingressKey, stream.status === 'live');
  }

  const port = Number(process.env.RTMP_PORT || 1935);
  const secret = randomUUID();
  const nms = new NodeMediaServer({
    bind: '127.0.0.1',
    rtmp: { port },
    auth: { publish: true, play: true, secret },
    webadmin: { enable: false },
    store: { path: path.join(root, 'data') },
  });

  function sign(streamPath) {
    const expiry = Math.floor(Date.now() / 1000) + 60;
    const digest = createHash('md5').update(`${streamPath}-${expiry}-${secret}`).digest('hex');
    return `${expiry}-${digest}`;
  }

  nms.on('prePublish', (session) => {
    // NMS v4 verifies the signature immediately after this synchronous hook.
    session.streamQuery = keys.has(session.streamPath) ? { sign: sign(session.streamPath) } : {};
  });

  nms.on('postPublish', (session) => {
    // NMS emits postPublish before accepting or rejecting a duplicate publisher.
    queueMicrotask(() => {
      const entry = keys.get(session.streamPath);
      if (!entry || session.broadcast.publisher !== session || entry.publisher === session || session.socket.destroyed) return;
      entry.packager?.kill();
      const output = path.join(root, randomUUID());
      try {
        mkdirSync(output, { recursive: true });
      } catch (err) {
        console.warn('Could not prepare OBS playback:', err.message);
        session.socket.destroy();
        return;
      }
      const input = `rtmp://127.0.0.1:${port}${session.streamPath}?sign=${sign(session.streamPath)}`;
      const ffmpeg = spawn(ffmpegPath, [
        '-nostdin', '-loglevel', 'error', '-rw_timeout', '10000000', '-i', input,
        '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-f', 'hls',
        '-hls_time', '2', '-hls_list_size', '5', '-hls_start_number_source', 'epoch',
        '-hls_segment_filename', path.join(output, 'index%d.ts'),
        '-hls_flags', 'delete_segments+temp_file', path.join(output, 'index.m3u8'),
      ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });

      let diagnostic = '';
      ffmpeg.stderr.on('data', (chunk) => { diagnostic = (diagnostic + chunk).slice(-3000); });
      entry.publisher = session;
      entry.packager = ffmpeg;
      entry.directory = output;
      session.socket.once('close', () => {
        if (entry.packager === ffmpeg) entry.packager = null;
        ffmpeg.kill();
      });
      ffmpeg.once('error', (err) => console.warn('Could not launch OBS FFmpeg:', err.code));
      ffmpeg.once('close', (code) => {
        if (entry.packager === ffmpeg) {
          entry.packager = null;
          const detail = diagnostic.split(/\r?\n/).filter((line) => line && !line.includes('rtmp://') &&
            !line.includes(entry.key) && !line.includes('sign=')).join(' ').trim();
          console.warn('OBS HLS packager stopped:', code, detail);
          session.socket.destroy();
        }
        void rm(output, { recursive: true, force: true }).catch((err) => {
          console.warn('Could not remove OBS HLS files:', err.code);
        });
      });
    });
  });

  return nms.run();
}

module.exports = { region, register, revoke, directory, readyIds, allowPlayback, playbackDirectory, credentials, start };
