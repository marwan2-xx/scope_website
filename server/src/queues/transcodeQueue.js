const { Queue } = require('bullmq');

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null,
};

const transcodeQueue = new Queue('transcode', { connection });

transcodeQueue.on('error', (err) => {
  console.warn('Redis Queue connection warning (ensure Redis is running on port 6379):', err.message);
});

module.exports = transcodeQueue;
