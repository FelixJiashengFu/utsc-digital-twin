// Zak's advertises billiards and sports at 790 Military Trail. The fit-out
// and the games on the screens are illustrations, not a surveyed interior.
import * as THREE from 'three';

const sides=[-1,1], pi=Math.PI;
const ink=0x201f25, oak=0xc4864f, walnut=0x6f392b, brass=0xe0ab56;
const leather=0x9d3830, cream=0xffefc3, pine=0x14534e, felt=0x138369;

// Self-lit pictures keep the lettering and broadcast graphics legible at
// the other end of the room, without a video, network requests or an update loop.
function lightbox(k,x,w,h,paint) {
  k.box(x,2.76,-7.8,w+.11,h+.11,.14,ink);
  const canvas=document.createElement('canvas');
  canvas.width=960;
  canvas.height=540;
  paint(canvas.getContext('2d'));
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,toneMapped:false}));
  panel.position.set(x,2.76,-7.72);
  k.group.add(panel);
}

function neon(c) {
  c.fillStyle='#211b24';
  c.fillRect(0,0,960,540);
  c.shadowBlur=28;
  c.shadowColor=c.strokeStyle='#ff543b';
  c.lineWidth=8;
  c.beginPath();
  c.roundRect(28,28,904,484,80);
  c.stroke();
  c.textAlign='center';
  c.font='italic 900 290px Georgia, serif';
  c.lineWidth=7;
  c.strokeText('Zak’s',475,313,825);
  c.fillStyle='#fff4c4';
  c.fillText('Zak’s',475,313,825);
  c.shadowColor='#50ffe3';
  c.fillStyle='#90ffee';
  c.font='bold 63px Arial, sans-serif';
  c.fillText('BAR  &  GRILL',480,434);
  for (const x of [90,740]) c.fillRect(x,403,130,7);
}

function game(c,ice,zh) {
  const line=ice?'#c44953':'#eaf3cc';
  const circle=(x,y,r,col,fill=true)=>{
    c.beginPath();
    c.arc(x,y,r,0,2*pi);
    if (fill) { c.fillStyle=col; c.fill(); }
    else { c.strokeStyle=col; c.stroke(); }
  };
  c.lineWidth=5;
  for (let i=0;i<12;i++) {
    c.fillStyle=ice?(i%2?'#e2eef5':'#dfeaf1'):(i%2?'#56a557':'#448f51');
    c.fillRect(i*80,0,80,540);
  }
  c.fillStyle=line;
  c.fillRect(477,0,6,540);
  circle(480,271,100,ice?'#4970b4':line,false);
  for (const side of sides) {
    if (ice) {
      c.fillStyle='#376fbc';
      c.fillRect(480+side*208,0,8,540);
      for (const z of [138,408]) circle(480+side*327,z,72,line,false);
    } else {
      c.strokeStyle=line;
      c.strokeRect(side<0?-25:815,102,170,336);
      c.strokeRect(side<0?-25:910,195,75,150);
    }
    for (let i=0;i<5;i++) {
      const x=480+side*[305,91,216,61,360][i], y=[201,117,336,275,435][i]+side*22;
      circle(x+8,y+10,18,'#1225314a');
      circle(x,y,18,side<0?'#b32e31':'#0a378a');
      circle(x,y-8,10,ice?'#172c48':'#ffd090');
      if (ice) {
        c.strokeStyle='#24222a';
        c.beginPath(); c.moveTo(x,y+6); c.lineTo(x-side*33,y+20); c.stroke();
      }
    }
  }
  circle(471,264,ice?7:11,ice?'#172339':'white');
  c.fillStyle='#161e35'; c.fillRect(25,24,395,67);
  c.fillStyle='#c93434'; c.fillRect(25,24,12,67);
  c.fillStyle='#356bca'; c.fillRect(408,24,12,67);
  c.fillStyle='white'; c.font='bold 42px Arial, sans-serif';
  c.fillText(ice?'TOR    3 – 2    OTT':'TOR    1 – 0    MTL',52,72);
  c.fillStyle='#161e35'; c.fillRect(740,454,198,62);
  c.fillStyle='white'; c.font='bold 30px Arial, sans-serif';
  c.textAlign='center';
  c.fillText(ice?(zh?'冰球':'HOCKEY'):(zh?'足球':'SOCCER'),839,496);
}

function poolTable(k,x,z,racked) {
  k.block(x,z,1.6,2.9);
  k.shadow(x,z,2,3.35);
  const dark=0x381f1b;
  k.box(x,.61,z,1.48,.26,2.76,dark);
  k.box(x,.71,z,1.58,.08,2.86,walnut);
  k.box(x,.75,z,1.36,.02,2.64,felt);
  for (const s of sides) {
    k.box(x,.78,z+s*1.377,1.24,.1,.15,walnut);
    k.box(x,.78,z+s*1.306,1.22,.065,.04,pine);
    for (const t of sides) {
      k.cyl(x+s*.54,.26,z+t*1.08,.115,.081,.5,dark);
      k.cyl(x+s*.54,.042,z+t*1.08,.092,.095,.08,brass);
      k.box(x+s*.742,.78,z+t*.687,.145,.1,1.22,walnut);
      k.box(x+s*.67,.78,z+t*.68,.04,.065,1.2,pine);
      for (const p of [.34,.68,1.02])
        k.box(x+s*.735,.833,z+t*p,.027,.006,.027,cream,pi/4);
    }
    for (const t of [-1,0,1]) {
      k.cyl(x+s*.688,.777,z+t*1.35,.09,.09,.111,brass);
      k.cyl(x+s*.688,.805,z+t*1.35,.071,.071,.058,ink);
    }
  }
  const colors=[0xf7bd1c,0x2d64d5,0xce3330,0x6f459d,0xe46721,0x1b8155,0x882646,ink];
  const ball=(a,b,i)=>{
    const col=i<0?0xfffaf0:colors[i%8];
    k.ball(x+a,.79,z+b,.03,.03,.03,col);
    if (i>=8) for (const s of sides)
      k.ball(x+a+s*.019,.79,z+b,.012,.023,.023,0xfffaf0);
  };
  // Spacing is a ball diameter across and sqrt(3)/2 diameters between rows.
  const order=[0,9,5,13,7,4,6,8,2,11,12,1,14,10,3];
  let n=0;
  for (let row=0;row<5;row++) for (let j=0;j<=row;j++) {
    if (racked) ball((j-row/2)*.061,-.54-row*.053,order[n]);
    else if (n%3!==0) ball(.52*Math.cos(n*2.3),1.1*Math.sin(n*1.74),order[n]);
    n++;
  }
  ball(.095,.65,-1);
  k.box(x-.73,.85,z+.81,.04,.035,.04,0x568eb9);
  // Green enamel shades, undersides and a brass bar suspended above the felt.
  k.box(x,2.55,z,.05,.05,1.75,brass);
  for (const t of sides) k.cyl(x,3.365,z+t*.67,.011,.011,1.63,ink,8);
  for (const t of [-1,0,1]) {
    k.cyl(x,2.48,z+t*.79,.058,.058,.16,brass);
    k.cyl(x,2.3,z+t*.79,.105,.327,.24,pine,24);
    k.cyl(x,2.178,z+t*.79,.33,.33,.034,brass,24);
    k.cyl(x,2.156,z+t*.79,.31,.31,.018,cream,24);
  }
}

function bar(k) {
  k.block(0,-7.48,11.6,1.02);
  k.box(0,.5,-7.48,11.6,1,1,walnut);
  k.box(0,1.04,-7.48,11.7,.09,1.05,oak);
  for (let j=-3;j<=3;j++) {
    const x=j*1.6;
    k.box(x,.52,-6.96,1.51,.82,.04,ink);
    k.box(x,1.1,-7.4,1.45,.04,.32,brass);
    for(let i=-2;i<=2;i++) {
      const sx=x+i*.24, h=i%2?.2:.255, col=[pine,leather,0xe19638][(j+2*i+9)%3];
      k.cyl(sx,1.12+h/2,-7.4,.06,.066,h,col,10);
      k.cyl(sx,1.16+h,-7.4,.023,.031,.09,col,10);
      k.cyl(sx,1.22,-7.4,.068,.068,.072,cream,10);
    }
  }
  k.shadow(0,-5,9.4,1.65);
  k.block(0,-5,8.8,1.03);
  k.box(0,.52,-5,8.6,1,.84,walnut);
  k.box(0,1.06,-5,8.8,.11,1.03,oak);
  k.box(0,1,-4.536,8.65,.036,.05,brass);
  k.box(0,.165,-4.45,8.4,.033,.033,brass);
  for (let i=-4;i<=4;i++) {
    const x=i*.94;
    k.box(x,.57,-4.571,.84,.69,.032,0x47262a);
    k.box(x,.54,-4.54,.76,.59,.031,walnut);
    k.block(x,-3.88,.46,.46);
    k.cyl(x,.05,-3.88,.195,.212,.09,ink);
    k.cyl(x,.39,-3.88,.04,.045,.65,brass);
    k.cyl(x,.734,-3.88,.218,.219,.096,leather,24);
    k.cyl(x,.682,-3.88,.207,.207,.026,brass,24);
  }
  for (const side of sides) {
    const x=side*2.22;
    k.cyl(x,1.3,-5,.036,.036,.37,brass);
    k.box(x,1.47,-5,.62,.063,.083,brass);
    for (const n of [-1,0,1]) {
      k.cyl(x+n*.205,1.536,-4.933,.028,.014,.175,[ink,leather,pine][n+1]);
      k.ball(x+n*.205,1.61,-4.933,.045,.05,.045,cream);
    }
    k.plant(side*5.4,-5,1.43);
    k.block(side*5.4,-5,.78,.78);
  }
  lightbox(k,0,3.53,1.98,neon);
  for(const s of sides) lightbox(k,s*4.34,3.25,1.83,c=>game(c,s===-1,k.lang==='zh'));
}

function booth(k,side,z,num) {
  const x=side*5.91;
  k.block(x,z,1.8,2.22);
  k.shadow(x,z,2.01,2.56);
  for(const t of sides) {
    k.box(x,.24,z+t*.81,1.76,.47,.56,walnut);
    k.box(x,.5,z+t*.8,1.78,.104,.56,leather);
    k.box(x,.81,z+t*1.033,1.78,.8,.14,leather);
    k.box(x,1.217,z+t*1.033,1.81,.044,.15,walnut);
  }
  k.box(x,.79,z,1.7,.089,.85,oak);
  k.box(x,.39,z,.39,.76,.35,ink);
  for(const t of sides) {
    k.cyl(x+t*.46,.843,z,.172,.16,.017,cream,24);
    k.cyl(x+t*.46,.852,z,.141,.14,.006,0xe0cdab,24);
    k.cyl(x+t*.46,.925,z+.291,.052,.04,.18,pine);
  }
  k.cyl(x,3.12,z,.01,.01,2.14,ink,8);
  k.cyl(x,2.11,z,.064,.224,.242,brass);
  k.ball(x,1.997,z,.117,.081,.117,cream);
  k.box(side*6.91,2.46,z,.07,1.74,1.55,oak);
  k.sign(side*6.86,2.46,z,1.45,1.64,'TORONTO\n'+num,num===17?pine:leather,cream,-side*pi/2);
}

export function buildZaks(k) {
  k.room(0x915e42,0x334242,0x493b35);
  bar(k);
  for(const s of sides) {
    k.box(s*6.94,.67,0,.08,1.34,15.95,walnut);
    k.box(s*6.9,1.36,0,.12,.06,15.95,brass);
    poolTable(k,s*2.55,1.1,s===-1);
    [-2.4,1.1,4.6].forEach((z,i)=>booth(k,s,z,[23,17,93][i]));
    // Cues are stored in pairs of clips on each wall by the front windows.
    for(const y of [.28,1.49]) k.box(s*6.85,y,6.69,.19,.095,1.23,oak);
    for(let j=-2;j<=2;j++) {
      const z=6.69+j*.219;
      k.cyl(s*6.81,.5,z,.015,.024,.48,j%2?leather:ink,10);
      k.cyl(s*6.81,1.244,z,.008,.015,1.01,oak,10);
    }
    k.sign(s*6.83,2.16,6.69,1.48,.48,k.lang==='zh'?'台球  •  8 球':'8 BALL',ink,cream,-s*pi/2);
  }
  for(const z of [-5,-1.1,3.33,6.49]) k.box(0,4.02,z,13.95,.24,.205,walnut);
}
