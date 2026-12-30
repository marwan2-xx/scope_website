require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const connectDB = require('./config/db');
const { obsEnabled } = require('./config/streaming');
const transcodeWorker = require('./workers/transcodeWorker');

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || '*' },
});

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
  .then(() => obsEnabled && require('./utils/localObs').start())
  .then(() => server.listen(PORT, () => console.log(`Server running on port ${PORT}`)))
  .catch((err) => {
    console.error('Server startup failed:', err.message);
    process.exit(1);
  });

let shuttingDown = false;
const shutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    if (transcodeWorker) {
      await transcodeWorker.pause();
      await transcodeWorker.close();
    }
  } catch (err) {
    console.error('Worker shutdown failed:', err.message);
  } finally {
    io.close(() => process.exit(0));
  }
};

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);