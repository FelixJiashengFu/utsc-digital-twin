// The two accompanying musicians share Theo's continuous two-beat-per-second
// clock. Derive everything from that clock so seeking or waking a tab is safe.
import * as THREE from 'three';
import {festivalGround, festivalSite} from './festival-site.js?v=775537e84d';

const {PI,sin,cos,sqrt} = Math, tau=PI*2;
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const forward=v(0,0,1), tip=v(0,.022,.383), length=tip.length();
const stickAxis=tip.clone().normalize();
const ease=(x,a,b)=>THREE.MathUtils.smoothstep(x,a,b);

function armFor(part,name,side,body) {
  const upper=part(name+'Arm'), lower=part(name+'Forearm'), hand=part(name+'Hand');
  const shoulder=upper.position.clone().sub(body.position);
  const line=v(), pole=v(), elbow=v(), axis=v();
  function bone(mesh,from,to) {
    mesh.position.copy(from);
    axis.subVectors(to,from);
    // Local +Z is the limb axis. Restore unit scale on the cross-section.
    mesh.scale.set(1,1,axis.length()/(mesh===upper ? .280 : .267));
    mesh.quaternion.setFromUnitVectors(forward,axis.normalize());
  }
  function solve() {
    const a=.28,b=.267;
    upper.position.copy(shoulder).applyQuaternion(body.quaternion).add(body.position);
    line.subVectors(hand.position,upper.position);
    const d=Math.max(.001,line.length());
    line.normalize();
    pole.set(side*.61,-1,-.49);
    pole.addScaledVector(line,-pole.dot(line)).normalize();
    const along=(a*a-b*b+d*d)/(2*d);
    elbow.copy(upper.position).addScaledVector(line,along)
      .addScaledVector(pole,sqrt(Math.max(0,a*a-along*along)));
    bone(upper,upper.position,elbow);
    bone(lower,elbow,hand.position);
  }
  return {hand,solve};
}

function drummer(part,arm,side) {
  const crash=part(side<0?'CrashL':'CrashR');
  // Contact points lie on the actual drum heads or the inner, low ring
  // of the cymbal. The sticks are part of the grip mesh, from heel to bead.
  const pad=side<0?v(-.216,.794,.315):v(.169,.866,.389);
  const bronze=side<0?v(-.42,1.037,.18):v(.348,1.011,.32);
  const end=v(), dir=v();
  return beat=>{
    const time=beat+(side<0 ? .5 : 0), step=Math.floor(time), phase=time-step;
    const accent=n=>n%4===(side<0?1:3)?1:0;
    const mix=THREE.MathUtils.lerp(accent(step),accent(step+1),ease(phase,.16,.84));
    const lift=sin(PI*phase)**1.35;
    end.lerpVectors(pad,bronze,mix);
    const x=side*(.246+.069*mix+.025*lift), y=end.y+.124+.113*lift;
    end.y+=lift*(.474-.164*mix);
    const dx=end.x-x, dy=end.y-y;
    const z=end.z-sqrt(Math.max(0,length*length-dx*dx-dy*dy));
    arm.hand.position.set(x,y,z);
    arm.hand.quaternion.setFromUnitVectors(stickAxis,dir.subVectors(end,arm.hand.position).normalize());
    arm.solve();
    const since=(time-(side<0?1:3)+4)%4;
    crash.rotation.z=-side*.138*sin(since*tau*3.45)*Math.exp(-since*3.9);
  };
}

function pianist(part,arm,side) {
  const chord=side<0?[1,0,2,1,3,2,0,1]:[0,2,1,3,2,1,2,3];
  const keys=Array.from({length:4},(_,i)=>part('Keys'+(side<0?'L':'R')+i));
  return beat=>{
    const time=beat*(side<0?1:2), step=Math.floor(time), u=time-step;
    const note=chord[step%8], next=chord[(step+1)%8];
    // Raise the wrist before travelling to the next triad. The 24 moving
    // keys pivot about their back edges and release as the fingers lift.
    const travel=ease(u,.33,.89);
    const x=side*(.14+.084*THREE.MathUtils.lerp(note,next,travel));
    const press=1-ease(Math.min(u,1-u),.035,.23);
    const lift=sin(PI*ease(u,.2,.965));
    for (let i=0;i<keys.length;i++) keys[i].rotation.x=i===(u>.5?next:note) ? .059*press : 0;
    arm.hand.position.set(x,1.073-.010*press+.059*lift,.105+.025*lift);
    arm.hand.rotation.set(-.102*lift,0,side*.06*lift);
    arm.solve();
  };
}

export async function addCampusBand({scene,terrain,redraw}) {
  const {GLTFLoader}=await import('./vendor/GLTFLoader.js?v=775537e84d');
  const {scene:group}=await new GLTFLoader().loadAsync('guides/campus-band.glb'+'?v=775537e84d');
  const {x,y,lift}=festivalSite.stage;
  group.name='Campus band';
  group.position.set(x,festivalGround(terrain,x,y)+lift,-y);
  const materials=new Set();
  group.traverse(o=>{
    if(!o.isMesh) return;
    o.castShadow=o.receiveShadow=true;
    if(materials.has(o.material)) return;
    materials.add(o.material);
    // A little fill from the stage lamps preserves colour in the evening.
    o.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += .26 * diffuseColor.rgb;');
    };
  });
  const part=name=>group.getObjectByName(name);
  const players=['Perc','Synth'].map((tag,i)=>{
    const body=part(tag+'Body'), neck=part(tag+'Neck');
    const hands=[-1,1].map(side=>{
      const arm=armFor(part,tag+(side<0?'L':'R'),side,body);
      return (i?pianist:drummer)(part,arm,side);
    });
    return beat=>{
      body.rotation.x=.025+.043*sin(beat*tau+i);
      body.rotation.z=.049*sin(beat*PI+i*.92);
      neck.rotation.y=.08*sin(beat*PI*.5+i)+(i?-.20:.18);
      neck.rotation.x=.098+.086*cos(beat*tau+i*.62);
      for(const play of hands) play(beat);
    };
  });
  function update(beat) {
    if(!Number.isFinite(beat)) return;
    const time=THREE.MathUtils.euclideanModulo(beat,8);
    for(const play of players) play(time);
  }
  update(0);
  redraw();
  // The caller mounts this group with the rest of the live festival.
  return {group,update};
}
