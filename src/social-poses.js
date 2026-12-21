// A second animation layer for the Rocketbox rigs. All targets are in metres,
// relative to the actor's ground point (+Y up, +Z forward). The map transform
// and the mixer's unmodified local transforms are never used as scratch space.
import {Vector3,Quaternion,Matrix4,Euler,BufferAttribute} from 'three';

const v=(x,y,z)=>new Vector3(x,y,z);
const q=()=>new Quaternion();
const rot=(x,y=0,z=0)=>q().setFromEuler(new Euler(x,y,z,'YXZ'));
const {sin,cos,PI}=Math, tau=2*PI;
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const mix=(a,b,t)=>a+(b-a)*t;
const gripOffset=v(.086,.062,-.002);

// Mixamo X runs along the limb. A shared bend plane keeps roll consistent
// across each elbow or knee.
function basis(x,y) {
  x.normalize();
  const z=v().crossVectors(x,y).normalize();
  return q().setFromRotationMatrix(new Matrix4().makeBasis(x,v().crossVectors(z,x),z));
}
function handFrame(side,up,across=0,roll=0) {
  return rot(-up,-side*across).multiply(basis(v(0,0,1),v(-side,0,0)))
    .multiply(rot(side*roll));
}

// The long skirt has a loose, round back hem. Its two thigh weights alone
// pull the hem through the cushion. Flatten just that panel as the wearer
// sits. A private morph leaves the shared GLB and all other instances intact.
function skirtFold(mesh) {
  const original=mesh.geometry, folded=original.clone();
  const pos=folded.attributes.position, delta=new BufferAttribute(new Float32Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++) {
    const y=pos.getY(i), x=pos.getX(i);
    const depth=.078+.14*(y-.70)+1.1*x*x;
    delta.setXYZ(i,0,0,y>.63 && y<.87 ? Math.max(0,-pos.getZ(i)-depth) : 0);
  }
  folded.morphTargetsRelative=true;
  folded.morphAttributes.position=[delta];
  mesh.geometry=folded;
  mesh.updateMorphTargets();
  return {
    blend(value) { mesh.morphTargetInfluences[0]=value; },
    dispose() {
      mesh.geometry=original;
      mesh.morphTargetInfluences=mesh.morphTargetDictionary=undefined;
      folded.dispose();
    },
  };
}

// Call reset before a mixer tick and apply afterwards. Keep root fixed at the
// seat centre for sit (weight 0 is standing .40 m ahead). Beat is continuous,
// distance is in metres, and sip controls either drinking or a cup handoff.
// For a high five, aim both roots at each other, 1 m apart. Pass identical
// elapsed seconds (0..2.3) and contactHeight in metres above each local
// ground point. The palms meet from 1.02 to 1.18 s, including on a slope.
export function createSocialPose(root) {
  let skin,tee=false;
  const bones={};
  root.traverse(o=>{
    if(o.isSkinnedMesh && !skin) skin=o.skeleton;
    if(o.name==='Shoes') tee=true;
    if(o.isBone) bones[o.name.replace(/^mixamorig/,'')]=o;
  });
  const {Hips,Spine,Spine1,Spine2,Neck,Head}=bones;
  if(!Hips || !skin) return {reset(){},apply(){},dispose(){}};
  const bind=new Map();
  for(const [i,b] of skin.bones.entries()) {
    const p=v(), r=q();
    skin.boneInverses[i].clone().invert().decompose(p,r,v());
    bind.set(b,{p,r});
  }
  const male=bones.LeftForeArm.position.length()>.27;
  const height=bind.get(Hips).p.y;
  const sole=male ? .103 : tee ? .105 : .101;
  const pack=!!root.getObjectByName('HikingPants');
  const jacket=!!root.getObjectByName('VarsitySleeves');
  const hipHeight=male ? .144 : tee ? .129 : .132;
  const seatZ=pack ? .116 : jacket ? .025 : -.015;
  const curl=male ? [.475,.548,.418,.12] : [.52,.588,.47,.18];
  const palmGap=male ? .055 : root.getObjectByName('Skin_tee') ? .033 : .0445;
  // Palm pad relative to the wrist, calibrated against each rig's skinned
  // hand surface. A small forward pitch keeps the cuffs clear of the slap.
  const [padX,padY,padZ,pitchFive]=male ? [.003,.009,.054,.254] :
    root.getObjectByName('Skin_tee') ? [.008,.045,.033,.141] : [.008,.018,.045,.238];
  const folds=[];
  const limbs=[-1,1].map(side=>{
    const prefix=side<0?'Right':'Left', get=name=>bones[prefix+name];
    const fingers=['Index','Middle','Ring','Pinky','Thumb'].map(name=>[1,2,3].map(i=>get('Hand'+name+i)));
    return {side,thigh:get('UpLeg'),shin:get('Leg'),foot:get('Foot'),toe:get('ToeBase'),
      arm:get('Arm'),elbow:get('ForeArm'),hand:get('Hand'),shoulder:get('Shoulder'),fingers};
  });
  const tracked=Object.values(bones).filter(b=>b.name.startsWith('mixamorig') && !b.name.endsWith('Eye'))
    .map(b=>({b,r:q(),arm:/Shoulder|Arm|Hand/.test(b.name)}));
  const base=v();
  let active=false, held=null;

  // The actor rigs and their body containers all have unit scale. Walk up
  // only the required bones, never the scene or all skinned vertices.
  function point(b) {
    const p=v();
    for(;b!==root;b=b.parent) p.applyQuaternion(b.quaternion).add(b.position);
    return p;
  }
  const ankleLevel=()=>Math.min(point(limbs[0].foot).y,point(limbs[1].foot).y);
  function orientation(b) {
    const r=q();
    for(;b!==root;b=b.parent) r.premultiply(b.quaternion);
    return r;
  }
  function set(b,r) {
    b.quaternion.copy(orientation(b.parent).invert().multiply(r));
  }
  function neutral(b,offset=q()) { set(b,offset.multiply(bind.get(b).r)); }
  function local(b) {
    return bind.get(b.parent).r.clone().invert().multiply(bind.get(b).r);
  }
  function solve(upper,lower,end,goal,pole,rotation) {
    const start=point(upper), axis=goal.clone().sub(start);
    const a=lower.position.length(), b=end.position.length();
    const d=Math.max(Math.abs(a-b)+.001,Math.min(a+b-.0005,axis.length()));
    axis.normalize();
    const bend=pole.addScaledVector(axis,-axis.dot(pole)).normalize();
    const along=(a*a-b*b+d*d)/(2*d);
    const first=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
    const second=axis.multiplyScalar(d).sub(first);
    set(upper,basis(first,bend));
    const frame=basis(second,bend);
    if(end.name.endsWith('Hand')) {
      // Distribute pronation between forearm and wrist.
      const thumb=v(0,0,end===limbs[0].hand?1:-1).applyQuaternion(rotation).applyQuaternion(frame.clone().invert());
      frame.multiply(rot(-.9*thumb.z));
    }
    set(lower,frame);
    set(end,rotation);
  }
  function reset() {
    if(!active) return;
    for(const {b,r} of tracked) b.quaternion.copy(r);
    Hips.position.copy(base);
    for(const fold of folds) fold.blend(0);
    if(held?.parent===limbs[0].hand) held.visible=false;
    active=false;
  }
  function attach(cup) {
    if(cup!==held || (cup && cup.parent!==limbs[0].hand)) {
      if(held?.parent===limbs[0].hand) {
        held.visible=false;
        held.removeFromParent();
      }
      held=cup;
      if(held) limbs[0].hand.add(held);
    }
    if(held) {
      held.visible=true;
      held.position.copy(gripOffset);
      held.quaternion.copy(basis(v(0,1,0),v(0,0,1)));
    }
  }
  function fingers(l,grip,closed) {
    for(const [i,digit] of l.fingers.entries()) {
      if(i===4) {
        if(grip) {
          // The opposing thumb stays behind the cup, clear of its rim.
          digit[0].quaternion.copy(basis(v(-.11,1,.12),v(0,0,-1)));
          digit[1].quaternion.copy(rot(0,0,-.09));
          digit[2].quaternion.copy(rot(0,0,-.73));
        } else {
          digit[0].quaternion.copy(basis(v(.85,.05+closed*.35,-l.side*.5),v(0,0,l.side)));
          digit[1].quaternion.copy(rot(0,0,.22));
          digit[2].quaternion.copy(rot(0,0,.19));
        }
      } else {
        const angles=grip ? [curl[i],.78,.53] : [closed*.75,closed*.96,closed*.62];
        for(let j=0;j<3;j++) digit[j].quaternion.copy(rot(0,0,angles[j]));
      }
    }
  }
  function heartFingers(l) {
    // Curl the fingers in four neighbouring arcs. The index fingers meet at
    // the notch. The opposed thumbs point inwards to meet at the lower tip.
    for(const [i,digit] of l.fingers.entries()) {
      if(i===4) {
        digit[0].quaternion.copy(basis(v(-.22,1,l.side*.10),v(0,0,l.side)));
        digit[1].quaternion.copy(rot(0,0,.08));
        digit[2].quaternion.copy(rot(0,0,.12));
      } else {
        digit[0].quaternion.copy(rot(0,-l.side*.06,i===1 ? .345 : .59+.08*i));
        digit[1].quaternion.copy(rot(0,0,.74+.12*i));
        digit[2].quaternion.copy(rot(0,0,.62+.07*i));
      }
    }
  }
  function apply(state={}) {
    if(active) reset();
    if(!state) { attach(null); return; }
    const {pose='stand',talking=false,time=0,beat=time*2,cup=null,seatHeight=.47}=state;
    const weight=clamp(state.weight??1), look=Math.max(-1,Math.min(1,state.look||0));
    const seated=pose==='sit', dance=pose==='dance', clap=pose==='clap', cheer=pose==='cheer';
    const serve=pose==='serve', jog=pose==='jog', drink=pose==='drink', wave=pose==='wave';
    const sip=clamp(state.sip||0), reach=serve?sip:0, drinking=serve?0:sip;
    const five=pose==='highfive', heart=pose==='heart', bow=pose==='bow';
    const gesture=five || heart || bow;
    // Omit elapsed for a held photo pose. A timed gesture starts and ends
    // exactly on the live animation underneath it, even after seeking.
    const elapsed=state.elapsed??1.1;
    const amount=gesture ? weight*ease(elapsed/.69)*ease((2.3-elapsed)/.72) : weight;
    const reachFive=five ? ease((elapsed-.52)/.50)*ease((1.64-elapsed)/.46) : 0;
    const holding=!gesture && (!!cup || serve || drink);
    attach(gesture?null:cup);
    if(gesture && !amount) return;
    if(!gesture && !holding && !seated && !dance && !clap && !cheer && !jog && !wave && !look) return;
    for(const {b,r} of tracked) r.copy(b.quaternion);
    base.copy(Hips.position);
    const startFloor=gesture && amount<1 ? ankleLevel() : 0;
    active=true;

    const s=seated?weight:0, phase=(state.distance??time*2.8)/1.92;
    if(s>.48 && !tee && !male) {
      if(!folds.length) for(const name of ['Outfit_original','CampusTop']) {
        const mesh=root.getObjectByName(name);
        if(mesh && !mesh.morphTargetInfluences) folds.push(skirtFold(mesh));
      }
      for(const fold of folds) fold.blend(ease((s-.48)/.33));
    }
    const swing=sin(beat*PI), pulse=.5+.5*cos(beat*tau), groove=sin(beat*PI*.5);
    const breath=sin(time*2.9)*.009;
    const talk=talking?(.5+.5*sin(time*4.8)):0;
    const stand=gesture || seated || dance || cheer || clap || serve || jog;
    if(stand) {
      let x=0,y=height,z=0;
      if(seated) {
        y=mix(height,seatHeight+hipHeight,ease(s));
        z=mix(.4,seatZ,ease(s));
      } else if(gesture) {
        y-=bow ? .027 : .016;
        z=bow ? -.044 : five ? .022+.035*reachFive : 0;
      } else if(jog) {
        x=.018*sin(tau*phase);
        y-=.075+.038*cos(2*tau*(phase-.155));
      } else if(serve) {
        y-=.058*reach;
        z=.144*reach;
      } else {
        x=(dance?-.066:-.018)*swing;
        y-=(dance ? .047 : .017)+(dance ? .048 : .018)*pulse;
      }
      Hips.position.set(x,y,z).sub(point(Hips.parent));
      neutral(Hips);
      neutral(Spine,rot(bow ? .38 : 0));
      for(const l of limbs) {
        const k=l.side;
        let ankle=v(k*.12,sole,-.036), pitch=0;
        if(seated) ankle.set(k*.134,sole,.377+k*.018);
        if(dance) {
          const lift=Math.max(0,k*swing)**2;
          ankle.set(k*(.153+.088*lift),sole+.081*lift,-.038+.087*lift*groove);
          pitch=.15*lift;
        }
        if(jog) {
          const cycle=phase+(k===1 ? .5 : 0), u=cycle-Math.floor(cycle);
          const flight=clamp((u-.33)/.67), lift=sin(PI*flight);
          // The planted foot travels back exactly as far as the actor
          // advances. Roll onto the toe before lifting the returning shoe.
          pitch=.59*ease((u-.24)/.18)*(1-ease((u-.45)/.32));
          const roll=male ? .235 : .21;
          const z=u<.33 ? .266-u*1.92 : mix(-.3676,.266,ease(flight))-.105*sin(tau*flight);
          ankle.set(k*.079,sole+.205*lift*lift+roll*sin(pitch),z+roll*(1-cos(pitch)));
        }
        const foot=rot(pitch,k*-.09).multiply(bind.get(l.foot).r);
        solve(l.thigh,l.shin,l.foot,ankle,v(k*.13,0,1),foot);
        l.toe.quaternion.copy(local(l.toe));
      }
    }

    // With the pelvis planted, let the spine, shoulders and eyes share
    // a look. Lean over the feet mid-rise and relax back onto the seat.
    let lean=.145;
    if(seated) lean=.125+.59*sin(PI*s)+(pack ? .2 : .085)*s;
    else if(jog) lean=.31;
    else if(serve) lean=.16+.61*reach;
    else if(bow) lean=.67;
    else if(five) lean=.17+(male ? .065 : .15)*reachFive;
    const sway=dance ? .11*swing : cheer ? .08*groove : jog ? .05*sin(tau*phase) : 0;
    const twist=dance ? .26*groove : jog ? .17*cos(tau*phase) : talk*.055;
    const gaze=(look+(talking ? .065*sin(time*2.1) : .036*sin(time*1.4)))*(1-drinking);
    const yaw=five ? .12+(male ? .045 : .14)*reachFive : (bow || heart) ? 0 : (twist+.37*gaze)*(1-reach);
    if(stand || holding) {
      neutral(Spine1,rot(bow ? .55 : lean*.64,yaw*.46,sway*.55));
      neutral(Spine2,rot(lean+breath,yaw,sway));
      neutral(Neck,rot(bow ? .72 : .13+lean*.2,.71*gaze+.5*twist,sway*.75));
    }
    neutral(Head,rot(bow ? .86 : .084+.05*talk+.06*drinking+.12*reach+breath,gaze+.25*twist,sway*.55));
    // Blend the body first. Even mid-rise, solve the gripping arm against
    // the final chest position so the drink stays upright.
    const alpha=seated ? ease(s/.27) : amount;
    if(alpha<1 && !gesture) {
      Hips.position.lerp(base.clone().add(v(0,0,seated ? .4 : 0)),1-alpha);
      for(const {b,r,arm} of tracked) if(!arm) b.quaternion.slerp(r,1-alpha);
    }
    const pelvis=point(Hips);
    for(const l of limbs) {
      const k=l.side, grip=k===-1 && holding;
      const raised=wave && k===-1;
      if(!stand && !grip && !raised) continue;
      const contact=five && k===-1;
      const rise=contact || cheer || raised ? .29 : dance ? .18 : 0;
      const forward=contact ? .32 : heart ? .18 : serve ? .18*reach : clap ? .16 : 0;
      neutral(l.shoulder,rot(lean,yaw-k*forward,sway+k*rise));
      const shoulder=point(l.arm);
      let target,rotation,closed=.14,pole=v(k*.74,-1,-.65);
      if(contact) {
        // Both players face +Z in local space. Put the fleshy part of the
        // palm at the centre plane, with fingers up and the thumb inwards.
        const depth=(state.separation??1)*.5;
        const high=state.contactHeight??1.54;
        const end=v(padX,high-padY,depth-padZ);
        target=v(-.272,shoulder.y+.065,.23).lerp(end,reachFive);
        target.y+=.08*sin(PI*reachFive);
        rotation=handFrame(k,1.30,.11,1.23).slerp(handFrame(k,PI/2-pitchFive,0,PI/2),reachFive);
        pole.set(-1,-1,-.81);
        closed=0;
      } else if(five) {
        target=shoulder.clone().add(v(.078,male ? -.49 : -.44,-.043));
        rotation=handFrame(k,-1.38,0);
      } else if(heart) {
        target=v(k*(male ? .092 : .096),shoulder.y-.135,.332);
        rotation=basis(v(-k*.27,.965,0),v(-k,0,.21));
        pole.set(k,-.92,-.45);
      } else if(bow) {
        target=v(k*.118,pelvis.y+.094,pelvis.z+.248);
        rotation=handFrame(k,-.86,.98,.63);
        pole.set(k,-.43,-1);
      } else if(grip) {
        const carry=v(-.18,pelvis.y+.33,.366+pelvis.z);
        const lip=point(bones.Bip01_MBottomLip);
        const tilt=.49*drinking;
        rotation=handFrame(k,tilt,.42);
        const top=rot(-tilt);
        const mouth=lip.add(v(0,-.0625,.043).applyQuaternion(top));
        const centre=carry.lerp(mouth,drinking);
        centre.z+=.070*sin(PI*drinking);
        if(serve) centre.lerp(v(0,1.1,.73),reach);
        target=centre.sub(gripOffset.clone().applyQuaternion(rotation));
        pole.set(-.72,-1+.45*reach,-.14);
      } else if(seated) {
        const chat=(k>0?1:.34)*talk;
        target=v(k*(.17+.04*chat),pelvis.y+.157+.142*chat,pelvis.z+.263+.064*chat);
        rotation=handFrame(k,-.33+.59*chat,.39,.95-.55*chat);
      } else if(raised) {
        // A held greeting, including at the shared shutter time. The short
        // ordinary greeting clip ends before a group countdown has elapsed.
        const tilt=.32*sin(time*5.7+beat*.05);
        target=shoulder.clone().add(v(-.271+.034*tilt,.24+.026*groove,.135));
        pole.set(-1,-.75,-.56);
        rotation=rot(0,0,tilt).multiply(handFrame(k,1.45,.2,1.32));
        closed=.02;
      } else if(clap) {
        const open=(1-pulse)**.64;
        target=v(k*(palmGap+.205*open),shoulder.y-.084+.026*groove,.332-.06*open);
        rotation=handFrame(k,.72,(male ? .22 : .129)+.20*open);
        closed=.035;
      } else if(cheer || dance) {
        const pump=.5+.5*sin(beat*PI*.5+k*.91);
        const high=cheer?1:.5+.5*sin(beat*PI*.25);
        const up=high*(.19+.16*pump);
        target=shoulder.clone().add(v(k*(.152+.088*pump)+.116*groove,up-.115*(1-high),.26-.11*high+.044*swing*k));
        pole.set(k*.95,-.8,-.56);
        rotation=handFrame(k,.63+.72*high,.21,.38);
        closed=cheer ? .11 : .54;
      } else if(jog) {
        const drive=.5+.5*k*cos(tau*phase);
        target=shoulder.clone().add(v(k*(.07-.12*drive),-.31+.298*drive,-.014+.338*drive));
        rotation=handFrame(k,.36+.49*drive,.34);
        closed=.8;
      } else {
        target=v(k*.264,1.118+.04*talk,.42+.10*reach);
        pole.set(.88,-.35,-1.2);
        rotation=handFrame(k,-.13,.46,.58);
      }
      solve(l.arm,l.elbow,l.hand,target,pole,rotation);
      if(heart) heartFingers(l);
      else fingers(l,grip,closed);
    }
    if(alpha<1) {
      // Blend a solved gesture as a whole. Interpolating the torso before
      // the arm solve would shift the palm away from its shared target.
      if(gesture) Hips.position.lerp(base,1-alpha);
      for(const {b,r,arm} of tracked) if(gesture || (arm && (!cup || !b.name.includes('Right')))) b.quaternion.slerp(r,1-alpha);
      // Blending knee rotations alone can straighten a planted leg and
      // sink the shoe into the pavement halfway through a bow.
      if(gesture) Hips.position.y+=mix(startFloor,sole,alpha)-ankleLevel();
    }
  }
  function dispose() {
    reset(); attach(null);
    for(const fold of folds) fold.dispose();
    folds.length=0;
  }
  return {apply,reset,dispose};
}
