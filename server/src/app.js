const media = require('./utils/mediaStorage');
const express = require('express');
const path = require('path');
const cors = require('cors');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { obsEnabled } = require('./config/streaming');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

app.use('/uploads', media.enabled ? media.serve : express.static(path.join(__dirname, '..', 'uploads')));
app.use('/avatars', media.enabled ? media.serve : express.static(path.join(__dirname, '..', 'avatars')));

if (obsEnabled) app.get('/live/:id/:file', (req, res, next) => {
  const { id, file } = req.params;
  if (!/^(index\.m3u8|index\d+\.ts)$/.test(file)) return next();
  const root = require('./utils/localObs').playbackDirectory(id);
  if (!root) return next();
  res.set('Cache-Control', 'no-store');
  res.type(file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t');
  res.sendFile(file, { root }, (err) => {
    if (err?.code === 'ENOENT') return next();
    if (err && !res.headersSent) next(err);
  });
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/clips', require('./routes/clips'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/streams', require('./routes/streams'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
