const { randomUUID } = require('node:crypto');
const { RtcTokenBuilder, RtcRole } = require('agora-token');
const Stream = require('../models/Stream');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const { obsEnabled } = require('../config/streaming');
const localObs = obsEnabled ? require('../utils/localObs') : null;

function agoraCredentials() {
  const { AGORA_APP_ID: appId, AGORA_APP_CERTIFICATE: certificate } = process.env;
  if (![appId, certificate].every((value) => /^[a-f0-9]{32}$/i.test(value || ''))) {
    throw httpError(503, 'Agora credentials are missing or invalid');
  }
  return { appId, certificate };
}

function liveStreamFilter() {
  if (!obsEnabled) return { status: 'live', source: { $ne: 'obs' } };
  return {
    status: 'live',
    $or: [{ source: { $ne: 'obs' } }, { _id: { $in: localObs.readyIds() }, source: 'obs' }],
  };
}

function liveStreamQuery() {
  return Stream.find(liveStreamFilter())
    .sort({ startedAt: -1 })
    .limit(50);
}

exports.listStreams = asyncHandler(async (req, res) => {
  const streams = await liveStreamQuery().populate('streamerId', 'username');
  res.json({ streams });
});

exports.getOwnLiveStatus = asyncHandler(async (req, res) => {
  const stream = await Stream.exists({ ...liveStreamFilter(), streamerId: req.user._id });
  res.set('Cache-Control', 'no-store').json({ live: Boolean(stream) });
});

exports.listLiveCreators = asyncHandler(async (req, res) => {
  const streams = await liveStreamQuery()
    .select('streamerId title')
    .populate('streamerId', 'username avatarUrl')
    .lean();
  const creators = new Map();
  for (const { _id: streamId, streamerId: creator, title } of streams) {
    if (creator && !creators.has(String(creator._id))) {
      creators.set(String(creator._id), { _id: creator._id, username: creator.username, avatarUrl: creator.avatarUrl, title, streamId });
    }
  }
  res.set('Cache-Control', 'no-store').json({ creators: [...creators.values()] });
});

exports.getLiveStream = asyncHandler(async (req, res) => {
  const stream = await Stream.findOne({ ...liveStreamFilter(), _id: req.params.id }).select('source');
  if (!stream) throw httpError(404, 'This stream is no longer live');
  res.json({ stream });
});

exports.listOwnObsStreams = asyncHandler(async (req, res) => {
  const streams = await Stream.find({
    streamerId: req.user._id,
    source: 'obs',
    ingressRegion: localObs.region,
    status: { $in: ['created', 'live'] },
    ingressKey: { $exists: true },
  }).select('+ingressKey').sort({ createdAt: -1 });

  res.set('Cache-Control', 'no-store').json({
    streams: streams.map((stream) => ({
      _id: stream._id,
      title: stream.title,
      status: localObs.playbackDirectory(stream.id) ? 'live' : 'created',
      obs: localObs.credentials(stream.ingressKey),
    })),
  });
});

exports.createStream = asyncHandler(async (req, res) => {
  if (!obsEnabled && req.body?.source === 'obs') throw httpError(404, 'Stream source unavailable');
  const stream = new Stream({
    title: req.body?.title,
    streamerId: req.user._id,
    agoraChannelName: randomUUID(),
    source: req.body?.source,
  });
  if (stream.source === 'obs') {
    const streamKey = randomUUID();
    stream.ingressRegion = localObs.region;
    stream.ingressKey = streamKey;
    await stream.save();
    localObs.register(stream.id, streamKey);
    return res.set('Cache-Control', 'no-store').status(201).json({
      stream: { _id: stream._id, title: stream.title, source: stream.source, status: stream.status },
      obs: localObs.credentials(streamKey),
    });
  }
  await stream.save();
  res.status(201).json({ stream });
});

exports.getAgoraToken = asyncHandler(async (req, res) => {
  const stream = await Stream.findById(req.params.id);
  if (!stream || stream.source === 'obs' || stream.status === 'ended') throw httpError(404, 'Stream is unavailable');

  const publisher = req.query.role === 'publisher';
  if (publisher && !stream.streamerId.equals(req.user._id)) {
    throw httpError(403, 'Only the stream owner can broadcast');
  }
  if (!publisher && stream.status !== 'live') throw httpError(409, 'Stream is not live yet');

  const { appId, certificate } = agoraCredentials();

  const channelName = stream.agoraChannelName;
  // UID 0 leaves the token unbound to a specific UID. Agora allocates one on join.
  const uid = 0;
  const role = publisher ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;
  const duration = 3600;
  const token = RtcTokenBuilder.buildTokenWithUid(appId, certificate, channelName, uid, role, duration, duration);
  res.set('Cache-Control', 'no-store').json({ appId, channelName, uid, token });
});

exports.getObsPlayback = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!localObs.playbackDirectory(id)) throw httpError(404, 'OBS stream is unavailable');
  res.set('Cache-Control', 'no-store').json({ url: `/live/${id}/index.m3u8` });
});

exports.startStream = asyncHandler(async (req, res) => {
  const filter = {
    _id: req.params.id, streamerId: req.user._id,
    ...(!obsEnabled && { source: { $ne: 'obs' } }),
  };
  const pending = await Stream.findOne(filter);
  if (!pending || pending.status === 'ended') throw httpError(404, 'Stream is unavailable to start');
  if (pending.source === 'obs') {
    if (!localObs.directory(pending.id)) {
      throw httpError(409, 'Waiting for OBS video. Start streaming in OBS, then try again in a few seconds.');
    }
    if (pending.status === 'live') {
      localObs.allowPlayback(pending.id);
      return res.json({ stream: { _id: pending._id, status: pending.status } });
    }
  }
  const stream = await Stream.findOneAndUpdate(
    { ...filter, status: 'created' },
    { $set: { status: 'live', startedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!stream) throw httpError(404, 'Stream is unavailable to start');
  if (stream.source === 'obs') localObs.allowPlayback(stream.id);
  res.json({ stream });
});

exports.endStream = asyncHandler(async (req, res) => {
  const filter = {
    _id: req.params.id, streamerId: req.user._id,
    ...(!obsEnabled && { source: { $ne: 'obs' } }),
  };
  const result = await Stream.updateOne(
    { ...filter, status: { $in: ['created', 'live'] } },
    { $set: { status: 'ended', endedAt: new Date() }, $unset: { ingressKey: 1 } }
  );
  if (result.matchedCount) localObs?.revoke(req.params.id);
  res.status(204).end();
});
