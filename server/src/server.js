require('dotenv').config();
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
NodeMediaServer = require('node-media-server');
const app = require('./app');
const connectDB = require('./config/db');
require('./workers/transcodeWorker');

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || '*' },
});

// Node Media Server for local RTMP streaming (OBS) & HLS packaging
const nmsConfig = {
  rtmp: {
    port: 1935,
    chunk_size: 60000,
    gop_cache: true,
    ping: 30,
    ping_timeout: 60,
  },
  trans: {
    ffmpeg: process.env.FFMPEG_PATH || 'ffmpeg',
    tasks: [
      {
        app: 'live',
        hls: true,
        hlsFlags: '[hls_time=2:hls_list_size=3:hls_flags=delete_segments]',
        dash: false,
      },
    ],
  },
  http: {
    port: 8000,
    mediaroot: path.join(__dirname, '..', 'uploads', 'live'),
    allow_origin: '*',
  },
};

const nms = new NodeMediaServer(nmsConfig);
try {
  nms.run();
  console.log('Node Media Server (RTMP) running on port 1935');
} catch (err) {
  console.warn('Failed to start Node Media Server:', err.message);
}

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  socket.on('join_stream', (streamId) => {
    socket.join(`stream_${streamId}`);
  });

  socket.on('send_chat', (data) => {
    const { streamId, user, text } = data;
    io.to(`stream_${streamId}`).emit('receive_chat', {
      user,
      text,
      createdAt: new Date(),
    });
  });

  socket.on('vote_poll', (data) => {
    const { streamId, pollId, optionIndex } = data;
    io.to(`stream_${streamId}`).emit('poll_updated', { pollId, optionIndex });
  });

  socket.on('disconnect', () => {
    // client disconnected
  });
});

app.set('io', io);

connectDB()
  .then(() => server.listen(PORT, () => console.log(`Server running on port ${PORT}`)))
  .catch((err) => {
    console.error('DB connection failed:', err.message);
    process.exit(1);
  });
