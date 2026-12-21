// Render the three companion portraits from the playable rigs in dist/.
// Build the site and start the local preview before running this command.
import {writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {browserOptions} from './browser.mjs';
import {companions} from '../src/campus-people.js';
import {hosts} from '../src/festival-people.js';
const site=new URL(process.argv[2] || 'http://localhost:8642/');
if (!['localhost','127.0.0.1'].includes(site.hostname)) throw Error('Use a local preview');
const browser=await chromium.launch(browserOptions);
try {
  const page=await browser.newPage({viewport:{width:480,height:480}});
  await page.route('**/portraits.html',r=>r.fulfill({contentType:'text/html',body:
    '<script type="importmap">'+JSON.stringify({imports:{three:'./vendor/three.module.min.js'}})+'</script>'}));
  await page.goto(new URL('portraits.html',site).href);
  for(const {id} of process.argv.includes('--hosts')?hosts:companions) {
    const data=await page.evaluate(async id=>{
      const T=await import('three'), {actorFor}=await import('./guide-actors.js');
      const scene=new T.Scene(), camera=new T.PerspectiveCamera(24,1,.01,10);
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(336,336);
      renderer.toneMapping=T.NeutralToneMapping;
      renderer.toneMappingExposure=1.09;
      scene.add(new T.HemisphereLight(0xfffaf8,0xbfccef,1.36));
      for(const [c,i,x,y,z] of [[0xffedde,2.6,-3,4,5],[0xd3e4ff,1.15,4,1,3],[0xffe8cd,3,1,3,-3]]) {
        const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);
      }
      const a=await actorFor(id);
      scene.add(a.root);
      a.pose('Idle',true);
      const span=id==='eli' ? .56 : id==='nora' ? .64 : .57;
      camera.position.set(.12,a.eyeLevel+.015,span/2/Math.tan(12*Math.PI/180));
      camera.lookAt(0,a.eyeLevel-.085,0);
      a.animate(.07,camera);
      renderer.render(scene,camera);
      const image=renderer.domElement.toDataURL('image/webp',.94);
      renderer.dispose();
      return image;
    },id);
    if(!data.startsWith('data:image/webp;base64,')) throw Error('WebP unavailable');
    const bytes=Buffer.from(data.split(',')[1],'base64');
    if(bytes.length<1024) throw Error('Empty portrait');
    writeFileSync(new URL('../src/guides/'+id+'.webp',import.meta.url),bytes);
    console.log(id,bytes.length);
  }
} finally { await browser.close(); }
