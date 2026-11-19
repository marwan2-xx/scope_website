const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

let RtcTokenBuilder, RtcRole;
try {
  const agora = require('agora-token');
  RtcTokenBuilder = agora.RtcTokenBuilder;
  RtcRole = agora.RtcRole;
} catch (e) {
  // agor-token optional or not installed yet
}

// GET /api/streams/token?channelName=...&role=publisher|subscriber
exports.getAgoraToken = asyncHandler(async (req, res) => {
  const { channelName } = req.query;
  if (!channelName) throw httpError(400, 'Channel name is required');

  const appId = process.env.AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;

  if (!appId || !appCertificate || !RtcTokenBuilder) {
    return res.json({
      token: 'mock-agora-token-' + Math.random().toString(36).substring(7),
      channelName,
      uid: 12345,
      appId: appId || 'mock-app-id',
    });
  }

  const uid = req.user ? parseInt(req.user._id.toString().slice(-8), 16) % 100000 : 0;
  const role = req.query.role === 'publisher' ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;
  const expirationTimeInSeconds = 3600;
  const currentTimestamp = Math.floor(Date.now() / 1000);
  const privilegeExpiredTs = currentTimestamp + expirationTimeInSeconds;

  const token = RtcTokenBuilder.buildTokenWithUid(
    appId,
    appCertificate,
    channelName,
    uid,
    role,
    privilegeExpiredTs,
    privilegeExpiredTs
  );

  res.json({ token, channelName, uid, appId });
});
