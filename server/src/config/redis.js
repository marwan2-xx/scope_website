function redisConnection() {
  const url = process.env.REDIS_URL;
  if (!url) {
    return {
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),
      maxRetriesPerRequest: null,
    };
  }

  try {
    const parsed = new URL(url);
    const db = parsed.pathname.slice(1);
    if (!['redis:', 'rediss:'].includes(parsed.protocol) || !parsed.hostname ||
        (db && !/^\d+$/.test(db))) throw new Error();

    return {
      host: parsed.hostname.replace(/^\[|\]$/g, ''),
      port: Number(parsed.port || 6379),
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      db: Number(db || 0),
      ...(parsed.protocol === 'rediss:' && { tls: { servername: parsed.hostname } }),
      maxRetriesPerRequest: null,
    };
  } catch {
    throw new Error('REDIS_URL must be a Redis TCP connection URL');
  }
}

module.exports = redisConnection;
