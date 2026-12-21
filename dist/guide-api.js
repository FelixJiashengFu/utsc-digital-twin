// Shared by direct browser connections and the optional, loopback-only Node relay.
// No credentials or conversations are persisted. Endpoints come from settings only.
export const endpoints = {
  chat: 'https://api.openai.com/v1/chat/completions',
  responses: 'https://api.openai.com/v1/responses',
  anthropic: 'https://api.anthropic.com/v1/messages',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
  ollama: 'http://127.0.0.1:11434/api/chat',
  custom: '',
};

export const sampleBody = JSON.stringify({ model: '{{model}}', messages: '{{messages}}', stream: false }, null, 2);
export const samplePath = 'choices.0.message.content';

export class ModelError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function endpointFor(endpoint, model, provider) {
  let url;
  try {
    url = new URL(endpoint.trim().replaceAll('{model}', encodeURIComponent(model)));
  } catch { throw new ModelError('endpoint'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback) ||
      url.username || url.password || url.hash ||
      [...url.searchParams.keys()].some(k => /^(key|token|access_token|api[-_]?key|authorization)$/i.test(k))) {
    throw new ModelError('endpoint');
  }
  // Accept both an OpenAI-compatible base URL and a full gateway path.
  if (provider === 'chat' || provider === 'responses') {
    const suffix = provider === 'chat' ? '/chat/completions' : '/responses';
    if (url.pathname === '/') url.pathname = '/v1' + suffix;
    else if (/\/v1\/?$/.test(url.pathname)) url.pathname = url.pathname.replace(/\/$/, '') + suffix;
  }
  return url.href;
}

// Substitute JSON values after parsing. Quotes/braces in user messages never become syntax.
function replaceValues(value, fields) {
  if (Array.isArray(value)) return value.map(v => replaceValues(v, fields));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceValues(v, fields)]));
  }
  if (typeof value !== 'string') return value;
  if (value === '{{messages}}') return fields.messages;
  if (value === '{{turns}}') return fields.turns;
  return value.replace(/{{(model|system|prompt|conversation)}}/g, (_, name) => fields[name]);
}

function customBody(template, model, system, turns, messages) {
  try {
    const raw = JSON.parse(template);
    if (!raw || typeof raw !== 'object' || !/{{(messages|turns|conversation|prompt)}}/.test(template)) throw new Error();
    return replaceValues(raw, { model, system, turns, messages, prompt: turns.at(-1).content,
      conversation: messages.map(m => m.role + ': ' + m.content).join('\n') });
  } catch { throw new ModelError('template'); }
}

function pathParts(path) {
  if (path === '$') return [];
  const parts = (path || '').replace(/^\$(?=[.\[])/,'').replace(/\[(\d+)\]/g, '.$1').replace(/^\./,'').split('.');
  if (parts.some(s => !/^[\w-]+$/.test(s) || ['__proto__','constructor','prototype'].includes(s))) throw new ModelError('path');
  return parts;
}

export function modelRequest(config, system, turns) {
  const { provider, token = '', model = '', endpoint = '' } = config;
  if (provider === 'relay') return { url:'./api/guide', headers:{}, body:{ system, turns } };
  if (!Object.hasOwn(endpoints, provider)) throw new ModelError('provider');
  if (provider !== 'custom' && !model.trim()) throw new ModelError('model');
  const url = endpointFor(endpoint, model, provider);
  const headers = {};
  const messages = [{ role:'system', content:system }, ...turns];
  let body;
  switch (provider) {
    case 'chat':
      body = { model, messages, stream:false };
      break;
    case 'responses':
      body = { model, instructions:system, input:turns, store:false };
      break;
    case 'anthropic':
      headers['anthropic-version'] = '2023-06-01';
      body = { model, system, messages:turns, max_tokens:1024 };
      break;
    case 'gemini':
      body = { systemInstruction:{ parts:[{text:system}] },
        contents: turns.map(m => ({ role:m.role === 'assistant' ? 'model' : 'user', parts:[{text:m.content}] })) };
      break;
    case 'ollama':
      body = { model, messages, stream:false, think:false };
      break;
    case 'custom':
      pathParts(config.path);
      body = customBody(config.template, model, system, turns, messages);
      break;
  }
  if (token) {
    const key = (provider === 'custom' && config.header) ||
      ({ anthropic:'x-api-key', gemini:'x-goog-api-key' })[provider] || 'Authorization';
    if (!/^[a-zA-Z][\w-]*$/.test(key) || /^(cookie|host|origin|referer|content-.*|sec-.*|proxy-.*)$/i.test(key) ||
        /[^\x20-\x7e]/.test(token)) throw new ModelError('header');
    headers[key] = key.toLowerCase() === 'authorization' ? 'Bearer ' + token : token;
  }
  return { url, headers, body };
}

export function readReply(config, data) {
  let value;
  switch (config.provider) {
    case 'chat': value = data?.choices?.[0]?.message?.content; break;
    case 'responses':
      value = data?.output_text ?? data?.output?.filter?.(x => x?.type === 'message').flatMap(m => m.content || []);
      break;
    case 'anthropic': value = data?.content; break;
    case 'gemini': value = data?.candidates?.[0]?.content?.parts; break;
    case 'ollama': value = data?.message?.content; break;
    case 'relay': value = data?.text; break;
    case 'custom':
      value = pathParts(config.path).reduce((obj,k) => obj && Object.hasOwn(obj,k) ? obj[k] : undefined, data);
      break;
  }
  if (Array.isArray(value)) value = value.map(part => typeof part === 'string' ? part :
    !part?.thought && (!part?.type || ['text','output_text'].includes(part.type)) ? part?.text : '').filter(Boolean).join('\n');
  if (typeof value !== 'string' || !value.trim()) throw new ModelError('format');
  return value.trim().slice(0, 12000);
}

async function readJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new ModelError('format');
  const decoder = new TextDecoder();
  let text = '', size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > 2 * 1024 * 1024) {
      await reader.cancel();
      throw new ModelError('format');
    }
    text += decoder.decode(value, { stream:true });
  }
  try { return JSON.parse(text + decoder.decode()); }
  catch { throw new ModelError('format'); }
}

export async function askModel(config, system, turns, signal) {
  const { url, headers, body } = modelRequest(config, system, turns);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) throw new ModelError('cancelled');
  signal?.addEventListener('abort', abort, { once:true });
  const timer = setTimeout(abort, 90000);
  try {
    const res = await fetch(url, { method:'POST', redirect:'error', mode:'cors', credentials:'omit',
      cache:'no-store', referrerPolicy:'no-referrer', signal:controller.signal,
      headers:{ 'Content-Type':'application/json', ...headers }, body:JSON.stringify(body) });
    if (!res.ok) {
      await res.body?.cancel();
      if (config.provider === 'relay' && res.status === 502) throw new ModelError('relayUnavailable');
      throw new ModelError('http', res.status);
    }
    return readReply(config, await readJson(res));
  } catch (e) {
    if (e instanceof ModelError) throw e;
    if (signal?.aborted) throw new ModelError('cancelled');
    if (controller.signal.aborted) throw new ModelError('timeout');
    throw new ModelError(config.provider === 'relay' ? 'relayUnavailable' : 'network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
