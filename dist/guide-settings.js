import { askModel, endpoints, modelRequest, sampleBody, samplePath } from './guide-api.js?v=6bff201466';

const $ = selector => document.querySelector(selector);
const relay = document.querySelector('meta[name="guide-relay"]');
export const defaultConnection = () => relay ? { provider:'relay', model:decodeURIComponent(relay.content) } : {provider:'map'};

export function modelError(error, words) {
  const code = [401,403].includes(error.status) ? 'auth' : error.status === 429 ? 'limit' : error.code;
  return (words.errors[code] || words.errors.unknown).replace('{status}', error.status);
}

export function modelSettings({ strings, apply }) {
  const form = $('#guideSettings'), provider = $('#guideProvider'), token = $('#guideToken');
  const chat = $('.guide-chat'), result = $('#guideTestResult'), test = $('#guideTest');
  const url = $('#guideUrl'), model = $('#guideModel'), header = $('#guideHeader');
  const template = $('#guideTemplate'), path = $('#guidePath');
  const all = $('#guideApplyAll');
  let request;
  const sample = [{role:'user',content:'Reply with OK.'}];
  provider.querySelector('[value=relay]').hidden = !relay;

  function fields() {
    const key = provider.value;
    const direct = Object.hasOwn(endpoints,key);
    $('#guideConnection').hidden = $('#guideConnection').disabled = !direct;
    $('#guideCustom').hidden = key !== 'custom';
    test.hidden = key === 'map';
    model.required = key !== 'custom';
    model.placeholder = key === 'ollama' ? 'qwen3:0.6b' : 'model-id';
    const words = strings();
    $('#guideExplanation').textContent = words[key + 'Help'] || words.remoteHelp;
    test.textContent = request ? words.testCancel : words.test;
  }
  function stop() {
    request?.abort();
    request = null;
    result.hidden = true;
    test.textContent = strings().test;
    $('#guideSave').disabled = false;
  }
  function open(guide, config) {
    chat.hidden = true;
    form.hidden = false;
    $('#guideConfigName').textContent = guide.name;
    provider.value = config.provider;
    url.value = config.endpoint || '';
    model.value = config.model || '';
    token.value = config.token || '';
    header.value = config.header || '';
    template.value = config.template || sampleBody;
    path.value = config.path || samplePath;
    all.checked = false;
    fields();
    $('.guide-fields').scrollTop = 0;
    provider.focus({preventScroll:true});
  }
  function close() {
    stop();
    form.reset();
    token.value = template.value = url.value = '';
    form.hidden = true;
    chat.hidden = false;
  }
  function read() {
    const kind = provider.value;
    if (kind === 'map') return { provider:'map' };
    if (kind === 'relay') return defaultConnection();
    const config = { provider:kind, endpoint:url.value.trim(), model:model.value.trim(), token:token.value.trim() };
    if (kind === 'custom') Object.assign(config, { header:header.value.trim(), template:template.value, path:path.value.trim() });
    modelRequest(config, 'Test', sample);
    return config;
  }
  function report(text, failed = false) {
    result.textContent = text;
    result.classList.toggle('failed', failed);
    result.hidden = false;
  }
  function back() {
    close();
    $('#guideSettingsBtn').focus();
  }
  $('#guideReturn').onclick = back;
  // Don't forward a token entered for one host to a newly typed host.
  url.oninput = () => { token.value = ''; };
  form.oninput = stop;
  provider.onchange = () => {
    stop();
    const kind = provider.value;
    url.value = endpoints[kind] || '';
    model.value = token.value = header.value = '';
    template.value = sampleBody;
    path.value = samplePath;
    fields();
  };
  test.onclick = async () => {
    if (request) return stop();
    if (!form.reportValidity()) return;
    const task = request = new AbortController();
    test.textContent = strings().testCancel;
    $('#guideSave').disabled = true;
    report(strings().testing);
    try {
      await askModel(read(), 'This is a connection test.', sample, task.signal);
      if (request === task) report(strings().success);
    } catch (e) {
      if (request === task) report(modelError(e, strings()), true);
    } finally {
      if (request === task) {
        request = null;
        test.textContent = strings().test;
        $('#guideSave').disabled = false;
      }
    }
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (request) return;
    try {
      const config = read();
      const every = all.checked;
      close();
      apply(config, every);
      $('#guideSettingsBtn').focus();
    } catch (e) { report(modelError(e, strings()), true); }
  };
  return { open, close, fields, back, visible:() => !form.hidden };
}
