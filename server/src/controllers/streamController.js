const { randomUUID } = require('node:crypto');
const { RtcTokenBuilder, RtcRole } = require('agora-token');
const Stream = require('../models/Stream');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

exports.listStreams = asyncHandler(async (req, res) => {
  const streams = await Stream.find({ status: 'live' })
    .sort({ startedAt: -1 })
    .limit(50)
    .populate('streamerId', 'username');
  res.json({ streams });
});

exports.createStream = asyncHandler(async (req, res) => {
  const stream = await Stream.create({
    title: req.body?.title,
    streamerId: req.user._id,
    agoraChannelName: randomUUID(),
  });
  res.status(201).json({ stream });
});

exports.getAgoraToken = asyncHandler(async (req, res) => {
  const stream = await Stream.findById(req.params.id);
  if (!stream || stream.status === 'ended') throw httpError(404, 'Stream is unavailable');

  const publisher = req.query.role === 'publisher';
  if (publisher && !stream.streamerId.equals(req.user._id)) {
    throw httpError(403, 'Only the stream owner can broadcast');
  }
  if (!publisher && stream.status !== 'live') throw httpError(409, 'Stream is not live yet');

  const appId = process.env.AGORA_APP_ID;
  const certificate = process.env.AGORA_APP_CERTIFICATE;
  if (![appId, certificate].every((value) => /^[a-f0-9]{32}$/i.test(value || ''))) {
    throw httpError(503, 'Agora credentials are missing or invalid');
  }

  const channelName = stream.agoraChannelName;
  // UID 0 leaves the token unbound to a specific UID. Agora allocates one on join.
  const uid = 0;
  const role = publisher ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;
  const duration = 3600;
  const token = RtcTokenBuilder.buildTokenWithUid(appId, certificate, channelName, uid, role, duration, duration);
  res.set('Cache-Control', 'no-store').json({ appId, channelName, uid, token });
});

exports.startStream = asyncHandler(async (req, res) => {
  const stream = await Stream.findOneAndUpdate(
    { _id: req.params.id, streamerId: req.user._id, status: 'created' },
    { $set: { status: 'live', startedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!stream) throw httpError(404, 'Stream is unavailable to start');
  res.json({ stream });
});

exports.endStream = asyncHandler(async (req, res) => {
  await Stream.updateOne(
    { _id: req.params.id, streamerId: req.user._id, status: { $in: ['created', 'live'] } },
    { $set: { status: 'ended', endedAt: new Date() } }
  );
  res.status(204).end();
});
