const { createReadStream, createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createHash } = require('node:crypto');
const {
  S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand,
  DeleteObjectCommand, DeleteObjectsCommand, ListObjectsV2Command,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const createR2Budget = require('./r2Budget');

const root = path.resolve(__dirname, '../..');
const { R2_BUCKET: bucket, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
const config = [bucket, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY];
if (config.some(Boolean) && !config.every(Boolean)) {
  throw new Error('Set all four Cloudflare R2 environment variables');
}
const client = bucket && new S3Client({
  endpoint: R2_ENDPOINT,
  region: 'auto',
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  forcePathStyle: true,
  maxAttempts: 1,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

const reserveRequest = client && createR2Budget(`${new URL(R2_ENDPOINT).origin}/${bucket}`, async () => {
  let bytes = 0;
  let token;
  do {
    const page = await listObjects({ ContinuationToken: token });
    for (const object of page.Contents || []) bytes += object.Size;
    token = page.NextContinuationToken;
  } while (token);
  return bytes;
});

async function listObjects(parameters) {
  await reserveRequest('write');
  return client.send(new ListObjectsV2Command({ Bucket: bucket, ...parameters }));
}

const types = {
  '.mp4': 'video/mp4', '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
};

function objectKey(url) {
  if (typeof url !== 'string' || !/^\/uploads\/(?:raw|media|avatars)(\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)?)*$/.test(url)) {
    throw new Error('Invalid media path');
  }
  return url.slice(1);
}

async function uploadFile(url, file = path.join(root, objectKey(url)), metadata) {
  if (!client) return;
  const { size } = await fs.stat(file);
  await reserveRequest('write', size);
  const body = createReadStream(file);
  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket, Key: objectKey(url), Body: body, ContentLength: size,
      ContentType: types[path.extname(url)], StorageClass: 'STANDARD', Metadata: metadata,
    }));
  } finally {
    body.destroy();
  }
}

async function presignUpload(url, size, contentType = 'video/mp4', expiresIn = 900) {
  if (!client) throw new Error('Object storage is not configured');
  await reserveRequest('write', size);
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey(url),
      ContentType: contentType,
      ContentLength: size,
    }),
    { expiresIn, signableHeaders: new Set(['content-type', 'content-length']) },
  );
}

async function headObject(url) {
  if (!client) return null;
  await reserveRequest('read');
  try {
    const object = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey(url) }));
    return { size: object.ContentLength, contentType: object.ContentType };
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}

async function migrateFile(url) {
  const key = objectKey(url);
  const file = path.join(root, key);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  const sha256 = hash.digest('hex');

  await reserveRequest('read');
  try {
    const object = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (object.Metadata?.sha256 === sha256 && object.StorageClass !== 'INFREQUENT_ACCESS') return;
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404) throw error;
  }
  await uploadFile(url, file, { sha256 });
}

async function uploadDirectory(url, migrating = false) {
  if (!client) return;
  const dir = path.join(root, objectKey(url));
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const child = url + '/' + entry.name;
    if (entry.isDirectory()) await uploadDirectory(child, migrating);
    else if (migrating) await migrateFile(child);
    else await uploadFile(child);
  }
}

async function withSource(url, consume) {
  const key = objectKey(url);
  if (!client) return consume(path.join(root, key));
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'scope-source-'));
  const file = path.join(dir, path.basename(key));
  try {
    await reserveRequest('read');
    const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    await pipeline(Body, createWriteStream(file));
    return await consume(file);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function deleteFile(url) {
  const key = objectKey(url);
  // Cloudflare R2 DeleteObject is free (neither Class A nor Class B), so skip reserveRequest('write')
  // to preserve monthly Class A quota and allow cleanup even when write quota is exhausted.
  if (client) await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  await fs.rm(path.join(root, key), { force: true });
}

async function deleteDirectory(url) {
  const key = objectKey(url);
  if (client) {
    let token;
    do {
      const page = await listObjects({ Prefix: key + '/', ContinuationToken: token });
      const keys = (page.Contents || []).map(({ Key }) => ({ Key }));
      // DeleteObjects (up to 1,000 keys per request) is also a free operation on Cloudflare R2.
      for (let i = 0; i < keys.length; i += 1000) {
        const result = await client.send(new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: keys.slice(i, i + 1000), Quiet: true },
        }));
        if (result.Errors?.length) {
          const error = new Error(`Failed to delete ${result.Errors.length} object(s): ${result.Errors[0].Key}`);
          error.$metadata = { httpStatusCode: result.$metadata?.httpStatusCode };
          throw error;
        }
      }
      token = page.NextContinuationToken;
    } while (token);
  }
  await fs.rm(path.join(root, key), { recursive: true, force: true });
}

async function serve(req, res, next) {
  if (!['GET', 'HEAD'].includes(req.method)) return next();
  const url = req.baseUrl + req.path;
  let key;
  try {
    key = objectKey(url);
  } catch {
    return next();
  }
  const contentType = types[path.extname(key)];
  if (!contentType) return next();

  const abort = new AbortController();
  const onClose = () => abort.abort();
  res.once('close', onClose);
  try {
    const Command = req.method === 'HEAD' ? HeadObjectCommand : GetObjectCommand;
    await reserveRequest('read');
    const object = await client.send(new Command({
      Bucket: bucket, Key: key, Range: req.headers.range,
    }), { abortSignal: abort.signal });
    res.set('Content-Type', contentType);
    res.set('Accept-Ranges', 'bytes');
    res.set('Cache-Control', 'public, max-age=300');
    if (object.ContentLength !== undefined) res.set('Content-Length', String(object.ContentLength));
    if (object.ContentRange) res.set('Content-Range', object.ContentRange);
    res.status(object.ContentRange ? 206 : 200);
    if (req.method === 'HEAD') return res.end();
    await pipeline(object.Body, res);
  } catch (error) {
    if (abort.signal.aborted) return;
    if (error.$metadata?.httpStatusCode === 404) return next();
    if (error.$metadata?.httpStatusCode === 416) return res.status(416).end();
    if (res.headersSent) return res.destroy(error);
    if (error.status === 503) return res.status(503).json({ message: error.message });
    console.error('Object Storage read failed:', error.name);
    res.status(502).json({ message: 'Media storage is unavailable' });
  } finally {
    res.off('close', onClose);
  }
}

module.exports = { enabled: Boolean(client), uploadFile, presignUpload, headObject, uploadDirectory, withSource, deleteFile, deleteDirectory, serve };
