// No provider or network. Exercise both localized replies and the optional
// model instructions against the same identifiers used by room walks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { greetVisitor, guideAnswer } from '../src/live-dialogue.js';
import { liveBuildings } from '../src/live-paths.js';

const data=JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
const campus=data.info.filter(b=>b.en && b.en!=='Shelter');
const byCode = code=>liveBuildings.find(b=>b.code===code).id;
assert.equal(campus.length,45);
assert.deepEqual(new Set(campus.map(b=>b.id)),new Set(liveBuildings.map(b=>b.id)));
for (const b of liveBuildings) {
  assert.equal(guideAnswer('mei',b.id,'en').destination,b.id);
  for (const lang of ['en','zh']) {
    const name=b[lang];
    const answer=guideAnswer('marcus',name,lang);
    // Hickory Hall and the Geodesic Domes have multiple named footprints.
    assert.equal(liveBuildings.find(p=>p.id===answer.destination)?.[lang],name);
    assert.ok(answer.text.length && answer.text.length<=240);
    assert.ok(answer.system.includes(b.en) && answer.system.length<1000);
    if (b.code) assert.equal(guideAnswer('olivia',b.code,lang).destination,byCode(b.code));
  }
}
console.log('PASS · 45 live building IDs, bilingual names and campus codes');

const asks=[
  ['@Mei，想找个地方自习','AC'],['@Mei, where’s the library?','AC'],['旧图书馆还在吗','BV'],
  ['带我们去吃饭','SL'],['Student center','SL'],['Is there a food court?','SL'],
  ['@Olivia 带大家去河谷','ML'],['Where is Miller Lash House?','ML'],['樱花林在哪里？','HW'],
  ['@Marcus EV 102 在哪儿？','EV'],['Environmental science and chemistry building','EV'],
  ['ic220','IC'],['Go to IC2','IA'],['从 IC 到 EV','EV'],['from SL to the library','AC'],
  ['Take me to a residence','SRC'],['I am looking for the gym','AQ'],['Pan Am','AQ'],
  ['Take me to AM','AM'],['Where are the EV chargers?','PC'],['I need coffee','SW'],
  ['Go to the old management wing','KW'],['北校区怎么走','IC'],['SAMIH','AM'],
  ['Can we meet up with classmates?','SL'],['我是校友，想和同学重聚','SL'],
];
for (const [text,code] of asks) {
  const lang=/[\u3400-\u9fff]/.test(text)?'zh':'en';
  assert.equal(guideAnswer('mei',text,lang).destination,byCode(code),text);
}
for (const question of ['Hi!','I am here.','I AM here','@Mei','去火星','www.example.org','w99999999','09 AM']) {
  assert.equal(guideAnswer('olivia',question,'en').destination,null,question);
}
for (const [id,code] of [['mei','SL'],['marcus','EV'],['olivia','ML']]) {
  for (const lang of ['en','zh']) {
    const hello=greetVisitor(id,'Maple',lang);
    assert.ok(hello.includes('Maple') && hello!==greetVisitor(id,'Maple',lang,true));
    const question=lang==='en'?'I am new here':'第一次来，推荐去哪儿？';
    const answer=guideAnswer(id,question,lang);
    assert.equal(answer.destination,byCode(code));
    assert.ok(answer.system.toLowerCase().startsWith('you are '+id));
    assert.match(answer.system,/visitor’s language/);
  }
}
console.log('PASS · guide personalities, greetings, aliases, alumni, food and library prompts');

const ev=byCode('EV');
for (const [query,expected] of [['几层？','5'],['哪年建成？','2015'],['带我去那里','带大家去'],['地址呢？','1065']]) {
  const answer=guideAnswer('marcus',query,'zh',ev);
  assert.equal(answer.destination,ev);
  assert.ok(answer.text.includes(expected),answer.text);
}
assert.equal(guideAnswer('mei','take us there','en','unknown').destination,null);
assert.equal(guideAnswer('mei','take us there','en',ev).destination,ev);
assert.equal(guideAnswer('mei','what about IC?','en',ev).destination,byCode('IC'));
assert.match(guideAnswer('olivia','Who designed it?','en',byCode('SW')).text,/John Andrews/);
assert.match(guideAnswer('marcus','Is EV open now?','en').text,/live hours/);
assert.match(guideAnswer('marcus','EV 220','en').text,/indoor signs/);
const probe=guideAnswer('mei','@Mei EV PRIVATE_QUERY_9','en');
assert.equal(probe.destination,ev);
assert.doesNotMatch(probe.system+probe.text,/PRIVATE_QUERY_9/);
assert.ok(probe.system.includes('2015') && probe.system.includes('1065 Military Trail'));
console.log('PASS · destination follow-ups, address, dates, room limits and model prompt isolation');
