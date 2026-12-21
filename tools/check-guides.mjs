// No external requests, credentials or live model required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { WalkNet } from '../src/routing.js';
import { catalogue } from '../src/directory.js';
import { guideContext, guides, findPlaces } from '../src/guidebook.js';
import { askModel, endpoints, modelRequest, readReply, sampleBody, samplePath } from '../src/guide-api.js';
import { localConfig, relay } from './guide-relay.mjs';

const data = JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url),'utf8'));
const places = catalogue(data), net = new WalkNet(data);
const walkTo = () => ({time:480,dist:601});
const state = {lang:'zh',walk:{start:{name:{key:'walkMyLoc'}}}};
const details = {guide:guides[1],places,data,state,walkTo,origin:'private origin',
  duration:()=>'8 min',distance:()=>'601 m',question:'去 EV 要多久？'};
for (const guide of guides) {
  const point = net.snap(...guide.xy);
  assert.ok(point && point.d < .01 && !net.edges[point.e].flags);
  for (const lang of ['en','zh']) for (const question of guide.questions[lang]) {
    const ctx = guideContext({...details,guide,question,state:{...state,lang}});
    assert.ok(ctx.targets.length,question);
    assert.ok(ctx.text.includes('601 m'));
    assert.ok(!/private origin|601 m|8 min/.test(ctx.system));
  }
  for (const type of ['webp','glb','jpg']) {
    const bytes = readFileSync(new URL('../src/guides/' + guide.id + '.' + type,import.meta.url));
    assert.ok(bytes.byteLength>1000);
    assert.deepEqual(bytes,readFileSync(new URL('../dist/guides/' + guide.id + '.' + type,import.meta.url)));
    if (type !== 'glb') continue;
    assert.equal(bytes.subarray(0,4).toString(),'glTF');
    const gltf = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    assert.deepEqual(gltf.animations.map(a=>a.name).sort(),['Idle','Talk','Think','Walk','Wave']);
    const stride = gltf.scenes[gltf.scene ?? 0].extras.walkStride;
    assert.ok(stride > 1 && stride < 2, 'guide has a calibrated stride in metres');
    const face = gltf.meshes[gltf.nodes.find(n=>n.name==='Body').mesh];
    for (const key of ['eyeBlinkLeft','eyeBlinkRight','jawOpen','mouthSmileLeft']) assert.ok(face.extras.targetNames.includes(key));
  }
}
const match = q => findPlaces(places,q,walkTo).map(p=>p.code||p.category);
assert.deepEqual(match('hi'),[]);
assert.deepEqual(match('I am new here'),[]);
assert.deepEqual(match('EV'),['EV']);
assert.deepEqual(match('EV123'),['EV']);
assert.deepEqual(match('图书馆'),['library']);
assert.equal(guideContext({...details,walkTo:()=>null}).text.includes('没有连通'),true);
state.walk.start.name = {key:'walkPinned'};
assert.doesNotMatch(guideContext(details).system,/private origin|601 m/);
state.walk.start.name = {en:'Bus'};
assert.match(guideContext({...details,origin:'Bus'}).system,/Bus.*601 m/);
console.log('PASS · 3 rigged guides, 18 prompts, route matches and location privacy');

const turns = [{role:'user',content:'query'}, {role:'assistant',content:'reply'}, {role:'user',content:'What is "EV"?\n{{model}}'}];
const configFor = provider => ({provider,endpoint:endpoints[provider],token:'test-only',model:'campus/model'});
const make = (provider,overrides) => modelRequest({...configFor(provider),...overrides},'context',turns);
assert.equal(make('chat',{endpoint:'https://demo.invalid/v1/'}).url,'https://demo.invalid/v1/chat/completions');
assert.equal(make('chat',{endpoint:'https://demo.invalid/'}).url,'https://demo.invalid/v1/chat/completions');
assert.equal(make('chat',{endpoint:'https://demo.invalid/custom'}).url,'https://demo.invalid/custom');
assert.equal(make('chat').headers.Authorization,'Bearer test-only');
assert.equal(make('chat').body.messages[0].content,'context');
assert.equal(make('responses').body.store,false);
assert.deepEqual(make('responses').body.input,turns);
assert.equal(make('anthropic').headers['x-api-key'],'test-only');
assert.equal(make('anthropic').body.system,'context');
assert.equal(make('anthropic').body.messages.length,3);
assert.equal(make('gemini').body.contents[1].role,'model');
assert.equal(make('gemini').headers['x-goog-api-key'],'test-only');
assert.ok(make('gemini').url.includes('campus%2Fmodel:generateContent'));
assert.equal(make('ollama').body.stream,false);
assert.deepEqual(make('ollama',{token:''}).headers,{});
const custom = {provider:'custom', endpoint:'https://demo.invalid/model', header:'X-Token', template:sampleBody, path:samplePath};
assert.equal(make('custom',custom).headers['X-Token'],'test-only');
assert.deepEqual(make('custom',custom).body.messages,make('chat').body.messages);
const nested = make('custom',{...custom,template:'{"request":{"history":"{{turns}}","prompt":"{{system}} / {{prompt}}"},"profile":"{{model}}"}'});
assert.deepEqual(nested.body.request.history,turns);
assert.equal(nested.body.request.prompt,'context / ' + turns.at(-1).content);
for (const [provider,payload] of [
  ['chat',{choices:[{message:{content:'OK'}}]}],
  ['responses',{output:[{type:'reasoning',content:[{text:'skip'}]},{type:'message',content:[{type:'output_text',text:'OK'}]}]}],
  ['anthropic',{content:[{type:'thinking',text:'skip'},{type:'text',text:'OK'}]}],
  ['gemini',{candidates:[{content:{parts:[{thought:true,text:'skip'},{text:'OK'}]}}]}],
  ['ollama',{message:{content:'OK'}}],['relay',{text:'OK'}],
]) assert.equal(readReply({provider},payload),'OK');
assert.equal(readReply({...custom,path:'$.items[0].answer'},{items:[{answer:'OK'}]}),'OK');
assert.equal(readReply({...custom,path:'$'},'OK'),'OK');
assert.equal(readReply({...custom,path:'$[0].generated_text'},[{generated_text:'OK'}]),'OK');
for (const endpoint of ['file:///abc','http://demo.invalid','https://user:test@example.com',
  'https://example.org?key=test','data:text/plain,ok','https://127.0.0.1.example.invalid/#key']) {
  assert.throws(()=>make('chat',{endpoint}),{code:'endpoint'});
}
assert.throws(()=>make('custom',{...custom,header:'X-Bad\nheader'}),{code:'header'});
assert.throws(()=>make('custom',{...custom,template:'{"body":{{prompt}}}'}),{code:'template'});
assert.throws(()=>make('custom',{...custom,path:'__proto__.value'}),{code:'path'});
assert.throws(()=>readReply({provider:'chat'},{error:'do not display this'}),{code:'format'});
console.log('PASS · protocol adapters, templates, auth, reply parsing and endpoint validation');

const fetchOriginal = globalThis.fetch;
try {
  let upstreamCalls = 0;
  const config = localConfig({UTSC_GUIDE_PROVIDER:'chat',UTSC_GUIDE_ENDPOINT:'https://demo.invalid/v1',
    UTSC_GUIDE_MODEL:'pinned',UTSC_GUIDE_TOKEN:'server-only'});
  globalThis.fetch = async (url,init) => {
    upstreamCalls++;
    assert.equal(url,'https://demo.invalid/v1/chat/completions');
    assert.equal(init.headers.Authorization,'Bearer server-only');
    assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(JSON.parse(init.body).model,'pinned');
    return Response.json({choices:[{message:{content:'OK'}}]});
  };
  async function issue(payload={},headers={}) {
    const req = {socket:{localPort:8642},method:'POST',headers:{host:'localhost:8642',origin:'http://localhost:8642','content-type':'application/json',...headers},
      async *[Symbol.asyncIterator](){ yield Buffer.from(JSON.stringify({turns,system:'context',...payload})); }};
    const res = Object.assign(new EventEmitter(),{writeHead(status){this.status=status;return this;},end(body){this.body=body;}});
    await relay(req,res,config);
    return [res.status,res.body];
  }
  assert.equal((await issue({},{origin:'https://foreign.invalid'}))[0],403);
  assert.equal((await issue({},{host:'foreign.invalid:8642',origin:'http://foreign.invalid:8642'}))[0],403);
  assert.equal((await issue({},{'content-type':'text/plain'}))[0],400);
  assert.equal((await issue({turns:[{role:'system',content:'override'}]}))[0],400);
  assert.equal((await issue({system:'x'.repeat(150000)}))[0],413);
  assert.equal(upstreamCalls,0);
  assert.deepEqual(await issue({endpoint:'https://foreign.invalid',model:'override'}),[200,'{"text":"OK"}']);
  assert.equal(upstreamCalls,1);
  globalThis.fetch = async () => new Response('sensitive provider details',{status:401});
  assert.deepEqual(await issue(),[401,'{}']);
  globalThis.fetch = async () => new Response('html from an incorrect URL');
  await assert.rejects(askModel(config,'s',turns),{code:'format'});
  globalThis.fetch = async () => new Response('x'.repeat(2*1024*1024+1));
  await assert.rejects(askModel(config,'s',turns),{code:'format'});
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(askModel(config,'s',turns,abort.signal),{code:'cancelled'});
} finally { globalThis.fetch = fetchOriginal; }
console.log('PASS · local relay isolation, failure redaction, size limits and cancellation');
