const { Queue } = require('bullmq');

const redisConnection = require('../config/redis');

const transcodeQueue = new Queue('transcode', { connection: redisConnection() });

transcodeQueue.on('error', (err) => {
  console.warn('Redis queue connection warning:', err.message);
});

module.exports = transcodeQueue;
