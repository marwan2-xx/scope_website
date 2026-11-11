const express = require('express');
const path = require('path');
const cors = require('cors');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/clips', require('./routes/clips'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/streams', require('./routes/streams'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;