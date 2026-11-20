const httpError = require('./httpError');

function gateway(region = process.env.AGORA_INGRESS_REGION) {
  const { AGORA_APP_ID: appId, AGORA_CUSTOMER_ID: id, AGORA_CUSTOMER_SECRET: secret } = process.env;
  if (!/^[a-f0-9]{32}$/i.test(appId || '') || !id || !secret || !['na', 'eu', 'ap', 'cn'].includes(region)) {
    throw httpError(503, 'OBS streaming requires Agora Media Gateway configuration');
  }
  const base = `https://api.agora.io/${region}/v1/projects/${appId}/rtls/ingress`;
  const authorization = `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;

  async function request(method, path, body) {
    let response;
    try {
      response = await fetch(base + path, {
        method,
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
    } catch {
      throw httpError(502, 'Could not reach Agora Media Gateway');
    }
    if (method === 'DELETE' && response.status === 404) return;
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.status !== 'success') {
      throw httpError(502, 'Agora Media Gateway rejected the OBS request');
    }
    return result.data;
  }

  return {
    region,
    server: `rtmp://rtls-ingress-prod-${region}.agoramdn.com/live`,
    async createKey(channel) {
      const data = await request('POST', '/streamkeys', {
        settings: { channel, uid: '1', expiresAfter: 86400 },
      });
      if (typeof data?.streamKey !== 'string' || !data.streamKey) {
        throw httpError(502, 'Agora Media Gateway did not return a stream key');
      }
      return data.streamKey;
    },
    async onlineStreams(channel) {
      const streams = await request('GET', `/online-streams?channel=${encodeURIComponent(channel)}`);
      if (!Array.isArray(streams)) throw httpError(502, 'Agora Media Gateway returned an invalid stream list');
      return streams.filter((stream) => stream.channel === channel);
    },
    deleteKey: (key) => request('DELETE', `/streamkeys/${encodeURIComponent(key)}`),
    disconnect: (sid) => request('DELETE', `/online-streams/${encodeURIComponent(sid)}`),
  };
}

module.exports = gateway;
