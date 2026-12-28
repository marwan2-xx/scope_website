const { createReadStream, createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const {
  S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand,
  DeleteObjectCommand, ListObjectsV2Command,
} = require('@aws-sdk/client-s3');

const root = path.resolve(__dirname, '../..');
const { OCI_BUCKET: bucket, OCI_ENDPOINT, OCI_REGION, OCI_ACCESS_KEY, OCI_SECRET_KEY } = process.env;
const config = [bucket, OCI_ENDPOINT, OCI_REGION, OCI_ACCESS_KEY, OCI_SECRET_KEY];
if (config.some(Boolean) && !config.every(Boolean)) {
  throw new Error('Set all five OCI Object Storage environment variables');
}
const client = bucket && new S3Client({
  endpoint: OCI_ENDPOINT,
  region: OCI_REGION,
  credentials: { accessKeyId: OCI_ACCESS_KEY, secretAccessKey: OCI_SECRET_KEY },
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

const types = {
  '.mp4': 'video/mp4', '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
};

function objectKey(url) {
  if (typeof url !== 'string' || !/^\/(?:uploads\/(?:raw|media)|avatars)(\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)?)*$/.test(url)) {
    throw new Error('Invalid media path');
  }
  return url.slice(1);
}

async function uploadFile(url, file = path.join(root, objectKey(url))) {
  if (!client) return;
  const { size } = await fs.stat(file);
  const body = createReadStream(file);
  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket, Key: objectKey(url), Body: body, ContentLength: size,
      ContentType: types[path.extname(url)],
    }));
  } finally {
    body.destroy();
  }
}

async function uploadDirectory(url) {
  if (!client) return;
  const dir = path.join(root, objectKey(url));
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const child = url + '/' + entry.name;
    if (entry.isDirectory()) await uploadDirectory(child);
    else await uploadFile(child);
  }
}

async function withSource(url, consume) {
  const key = objectKey(url);
  if (!client) return consume(path.join(root, key));
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'scope-source-'));
  const file = path.join(dir, path.basename(key));
  try {
    const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    await pipeline(Body, createWriteStream(file));
    return await consume(file);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function deleteFile(url) {
  const key = objectKey(url);
  if (client) await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  await fs.rm(path.join(root, key), { force: true });
}

async function deleteDirectory(url) {
  const key = objectKey(url);
  if (client) {
    let token;
    do {
      const page = await client.send(new ListObjectsV2Command({
        Bucket: bucket, Prefix: key + '/', ContinuationToken: token,
      }));
      for (const object of page.Contents || []) {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: object.Key }));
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
    console.error('Object Storage read failed:', error.name);
    res.status(502).json({ message: 'Media storage is unavailable' });
  } finally {
    res.off('close', onClose);
  }
}

module.exports = { enabled: Boolean(client), uploadFile, uploadDirectory, withSource, deleteFile, deleteDirectory, serve };
