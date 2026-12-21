// Explicit local launch only. Reuse an existing daemon, or run a temporary one.
// Never download a model, run a cloud tag, or change the user's Ollama settings.
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const base = 'http://127.0.0.1:11434';
async function installed() {
  const res = await fetch(base + '/api/tags',{signal:AbortSignal.timeout(10000)});
  if (!res.ok) throw new Error('Ollama HTTP ' + res.status);
  return (await res.json()).models.filter(m=>!m.remote_host && !m.remote_model && !/(:|-|^)cloud$/i.test(m.name));
}

export async function ollamaConfig(requested) {
  let models;
  try { models = await installed(); }
  catch (error) {
    if (error.cause?.code !== 'ECONNREFUSED' && error.name !== 'TimeoutError') throw error;
    console.log('Waiting for local Ollama · 正在等待本机 Ollama 就绪…');
    const daemon = spawn('ollama',['serve'],{
      windowsHide:true, stdio:'ignore',
      env:{...process.env, OLLAMA_HOST:base, OLLAMA_NUM_PARALLEL:'1', OLLAMA_MAX_LOADED_MODELS:'1',
        OLLAMA_KEEP_ALIVE:'30s', OLLAMA_NO_CLOUD:'1'},
    });
    let failed = false;
    daemon.on('error',()=>{failed=true;});
    process.once('exit',()=>{ if (daemon.pid && daemon.exitCode === null) daemon.kill(); });
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline && !failed) {
      await delay(400);
      try { models = await installed(); break; }
      catch (e) {
        if (e.cause?.code !== 'ECONNREFUSED' && e.name !== 'TimeoutError') throw e;
        if (daemon.exitCode !== null && e.cause?.code === 'ECONNREFUSED') break;
      }
    }
    if (!models) throw new Error('Start Ollama on 127.0.0.1:11434 and try again. 请先启动本机 Ollama。');
  }
  const model = requested ? models.find(m=>m.name===requested) :
    models.find(m=>m.name==='qwen3:0.6b') || models.sort((a,b)=>a.size-b.size)[0];
  if (!model) throw new Error('No matching local model. Check ollama list. 请用 ollama list 核对已安装的模型名称。');
  console.log('Ollama · '+model.name);
  return { provider:'ollama', endpoint:base+'/api/chat', model:model.name };
}
