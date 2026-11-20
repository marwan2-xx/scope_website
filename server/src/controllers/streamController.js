const { randomUUID } = require('node:crypto');
const { RtcTokenBuilder, RtcRole } = require('agora-token');
const Stream = require('../models/Stream');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const agoraIngress = require('../utils/agoraIngress');

function agoraCredentials() {
  const { AGORA_APP_ID: appId, AGORA_APP_CERTIFICATE: certificate } = process.env;
  if (![appId, certificate].every((value) => /^[a-f0-9]{32}$/i.test(value || ''))) {
    throw httpError(503, 'Agora credentials are missing or invalid');
  }
  return { appId, certificate };
}

exports.listStreams = asyncHandler(async (req, res) => {
  const streams = await Stream.find({ status: 'live' })
    .sort({ startedAt: -1 })
    .limit(50)
    .populate('streamerId', 'username');
  res.json({ streams });
});

exports.listOwnObsStreams = asyncHandler(async (req, res) => {
  const streams = await Stream.find({
    streamerId: req.user._id,
    source: 'obs',
    ingressKey: { $exists: true },
  }).select('+ingressRegion +ingressKey').sort({ createdAt: -1 });

  res.set('Cache-Control', 'no-store').json({
    streams: streams.map((stream) => ({
      _id: stream._id,
      title: stream.title,
      status: stream.status,
      obs: { server: agoraIngress(stream.ingressRegion).server, streamKey: stream.ingressKey },
    })),
  });
});

exports.createStream = asyncHandler(async (req, res) => {
  const stream = new Stream({
    title: req.body?.title,
    streamerId: req.user._id,
    agoraChannelName: randomUUID(),
    source: req.body?.source,
  });
  if (stream.source === 'obs') {
    await stream.validate();
    agoraCredentials();
    const gateway = agoraIngress();
    const streamKey = await gateway.createKey(stream.agoraChannelName);
    try {
      stream.ingressRegion = gateway.region;
      stream.ingressKey = streamKey;
      await stream.save();
    } catch (error) {
      await gateway.deleteKey(streamKey).catch(() => {});
      throw error;
    }
    return res.set('Cache-Control', 'no-store').status(201).json({
      stream: { _id: stream._id, title: stream.title, source: stream.source, status: stream.status },
      obs: { server: gateway.server, streamKey },
    });
  }
  await stream.save();
  res.status(201).json({ stream });
});

exports.getAgoraToken = asyncHandler(async (req, res) => {
  const stream = await Stream.findById(req.params.id);
  if (!stream || stream.status === 'ended') throw httpError(404, 'Stream is unavailable');

  const publisher = req.query.role === 'publisher';
  if (publisher && (stream.source === 'obs' || !stream.streamerId.equals(req.user._id))) {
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

exports.startStream = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, streamerId: req.user._id };
  const pending = await Stream.findOne(filter).select('+ingressRegion');
  if (!pending || pending.status === 'ended') throw httpError(404, 'Stream is unavailable to start');
  if (pending.source === 'obs' && pending.status === 'live') {
    return res.json({ stream: { _id: pending._id, status: pending.status } });
  }
  if (pending.source === 'obs') {
    const sessions = await agoraIngress(pending.ingressRegion).onlineStreams(pending.agoraChannelName);
    if (!sessions.some(({ status }) => status === 'Running')) {
      throw httpError(409, 'Waiting for OBS. Start streaming in OBS, then try again.');
    }
  }
  const stream = await Stream.findOneAndUpdate(
    { ...filter, status: 'created' },
    { $set: { status: 'live', startedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!stream) throw httpError(404, 'Stream is unavailable to start');
  res.json({ stream });
});

exports.endStream = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, streamerId: req.user._id };
  await Stream.updateOne(
    { ...filter, status: { $in: ['created', 'live'] } },
    { $set: { status: 'ended', endedAt: new Date() } }
  );
  const stream = await Stream.findOne(filter).select('+ingressKey +ingressRegion');
  if (stream?.ingressKey) {
    const gateway = agoraIngress(stream.ingressRegion);
    await gateway.deleteKey(stream.ingressKey);
    const sessions = await gateway.onlineStreams(stream.agoraChannelName);
    await Promise.all(sessions.map(({ sid }) => gateway.disconnect(sid)));
    await Stream.updateOne(filter, { $unset: { ingressKey: 1 } });
  }
  res.status(204).end();
});
