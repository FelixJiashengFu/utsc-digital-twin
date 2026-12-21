// Optional local gateway. Only this process knows the upstream and its key.
// The browser can submit text, never a URL, auth header, template or model ID.
import { askModel, endpoints, modelRequest } from '../src/guide-api.js';

export function localConfig(env) {
  const provider = env.UTSC_GUIDE_PROVIDER;
  if (!provider) return null;
  if (!Object.hasOwn(endpoints, provider)) throw new Error('Unsupported UTSC_GUIDE_PROVIDER');
  const config = {
    provider,
    endpoint: env.UTSC_GUIDE_ENDPOINT || endpoints[provider],
    model: env.UTSC_GUIDE_MODEL || '',
    token: env.UTSC_GUIDE_TOKEN || '',
    template: env.UTSC_GUIDE_BODY,
    path: env.UTSC_GUIDE_PATH,
    header: env.UTSC_GUIDE_HEADER,
  };
  modelRequest(config, '', [{role:'user',content:'test'}]); // validate before listening
  return config;
}

export async function relay(req, res, config) {
  const send = (status, text) => res.writeHead(status, {
    'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store',
  }).end(JSON.stringify(text ? { text } : {}));
  const port = req.socket.localPort;
  const host = req.headers.host;
  if (!config) return send(404);
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
      req.headers.origin !== 'http://' + host) return send(403);
  if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json') return send(400);
  let payload;
  try {
    let size = 0;
    const buffers = [];
    for await (const chunk of req) {
      if ((size += chunk.length) > 128 * 1024) return send(413);
      buffers.push(chunk);
    }
    payload = JSON.parse(Buffer.concat(buffers).toString('utf8'));
  } catch { return send(400); }
  const { system, turns } = payload || {};
  if (typeof system !== 'string' || system.length > 8000 || !Array.isArray(turns) ||
      turns.length < 1 || turns.length > 13 || turns.length % 2 !== 1 ||
      !turns.every((m,i) => m?.role === (i % 2 ? 'assistant' : 'user') &&
        typeof m.content === 'string' && m.content.length <= 12000)) return send(400);
  const abort = new AbortController();
  res.once('close', () => abort.abort());
  try {
    const messages = turns.map(({ role, content }) => ({ role, content }));
    const reply = await askModel(config, system, messages, abort.signal);
    if (!res.destroyed) send(200, reply);
  } catch (error) {
    if (!res.destroyed) send(error.status || (error.code === 'timeout' ? 504 : 502));
  }
}
