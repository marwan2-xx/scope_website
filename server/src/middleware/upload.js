const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const httpError = require('../utils/httpError');

const dir = path.join(__dirname, '..', '..', 'uploads', 'raw');
fs.mkdirSync(dir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, dir),
  filename: (req, file, cb) =>
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.mp4`),
});

module.exports = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB
  fileFilter: (req, file, cb) =>
    file.mimetype === 'video/mp4'
      ? cb(null, true)
      : cb(httpError(400, 'Only .mp4 files are allowed')),
});