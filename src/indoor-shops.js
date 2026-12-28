// Illustrative interiors, not surveyed floor plans or current menus. Dimensions in metres.
import * as THREE from 'three';

const shops = {
  coco: {
    name: 'CoCo', line: 'FRESH TEA & JUICE', brand: '#f36a20', ink: '#482f26', accent: '#85b99f',
    floor: '#dfd7cc', wall: '#f9eedb', wood: '#eab57c', seat: '#608c7b',
    items: [['Pearl milk tea','珍珠奶茶','tea'], ['Passion fruit tea','百香果茶','fruit'], ['Taro milk tea','芋香奶茶','taro']],
    slogan: ['Tea break','来杯奶茶'],
  },
  popeyes: {
    name: 'Popeyes', line: 'LOUISIANA KITCHEN', brand: '#ec5c14', ink: '#672344', accent: '#f4ad25',
    floor: '#d6c7b7', wall: '#f9e1be', wood: '#bc7445', seat: '#c34c28',
    items: [['Chicken sandwich','炸鸡汉堡','burger'], ['Fried chicken','香酥炸鸡','chicken'], ['Cajun fries','香辣薯条','fries']],
    slogan: ['Louisiana','路易斯安那'],
  },
  osmows: {
    name: 'Osmow’s', line: 'SHAWARMA', brand: '#922627', ink: '#142f33', accent: '#edb539',
    floor: '#cfcac0', wall: '#e9e2d1', wood: '#a87245', seat: '#22655b',
    items: [['Shawarma wrap','烤肉卷','wrap'], ['Rice bowl','烤肉饭','bowl'], ['Falafel','鹰嘴豆丸子','falafel']],
    slogan: ['Shawarma','中东烤肉'],
  },
  reginos: {
    name: 'Regino’s Pizza', line: 'PIZZA', brand: '#b3282b', ink: '#1c463c', accent: '#9eb36c',
    floor: '#d8d1c0', wall: '#f2e9cf', wood: '#c68c57', seat: '#90392d',
    items: [['Pepperoni','意式辣肠','pizza'], ['Margherita','玛格丽特','margherita'], ['Vegetarian','田园蔬菜','veggie']],
    slogan: ['Pizza time','披萨时光'],
  },
  'super-chicken': {
    name: 'Super Chicken', line: 'FRIED CHICKEN', brand: '#ba2824', ink: '#252124', accent: '#ffbd23',
    floor: '#bfbcb8', wall: '#efe2ca', wood: '#dfa054', seat: '#edaa31',
    items: [['Crispy chicken','脆皮炸鸡','chicken'], ['Chicken burger','鸡腿汉堡','burger'], ['Fries','薯条','fries']],
    slogan: ['Crunch!','咔嚓！'],
  },
};
export const teas=shops.coco.items;
const cream = '#fff5dd', steel = '#a4afaf', dark = '#29272a';
const pi = Math.PI;

// Original geometric illustrations for the lightbox and oversized wall prints.
function drawDish(c, type, x, y, scale, p) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.rotate(-.095);
  function oval(x,y,a,b,colour,angle=0) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x,y,a,b,angle,0,2*pi);
    c.fill();
  }
  function rect(x,y,w,h,r,colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.roundRect(x,y,w,h,r);
    c.fill();
  }
  oval(2,80,80,12,'#40261528');
  if (['tea','fruit','taro'].includes(type)) {
    const fill = { tea:'#cf8c54', fruit:'#ffb029', taro:'#ad90da' }[type];
    rect(12,-111,13,64,4,p.ink);
    const cup = (side,bottom,y,col) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-side,-57); c.lineTo(side,-57); c.lineTo(bottom,y); c.lineTo(-bottom,y);
      c.fill();
    };
    cup(62,47,80,'#fffefa');
    cup(55,41,73,fill);
    rect(-67,-68,134,13,6,cream);
    rect(-57,-74,114,9,4,'white');
    rect(-39,-43,9,58,5,'#ffffff6b');
    for (let n=0; n<10; n++) oval(((n%5)-2)*16,63-17*Math.floor(n/5)-(n%3)*3,7,7,type==='fruit'?'#a03b25':p.ink);
    if (type==='fruit') {
      oval(35,10,28,28,'#fff59c');
      for(let i=0; i<7; i++) oval(35+14*Math.cos(i*.9),10+14*Math.sin(i*.9),10,5,'#f99020',i*.9);
      oval(47,-19,19,8,'#679653',-.75);
    } else {
      oval(0,-7,25,25,p.brand);
      c.font='bold 17px Arial'; c.textAlign='center'; c.fillStyle='white'; c.fillText('CoCo',0,-1);
    }
  } else if (['pizza','margherita','veggie'].includes(type)) {
    oval(0,0,95,95,'#9b441d'); oval(0,-4,92,92,'#e49847');
    oval(0,-4,79,79,'#bb3523'); oval(0,-4,73,73,'#ffdc83');
    for (let i=0;i<12;i++) {
      const a=i*2.4, r=Math.sqrt(i)*19, x=r*Math.cos(a), y=r*Math.sin(a)-4;
      if (type==='pizza') {
        oval(x,y,13,13,'#b62f21'); oval(x-4,y-3,4,3,'#f86b32');
      } else {
        oval(x,y,13,12,type==='margherita'?'#fff6cd':'#c94328');
        oval(x+10,y+4,13,6,'#568641',a);
        if (type==='veggie') oval(x-8,y-12,6,6,p.ink);
      }
    }
  } else if (type==='burger') {
    rect(-78,34,156,40,20,'#e3852d');
    oval(0,35,84,13,'#72a938');
    for (let n=-4;n<=4;n++) oval(n*17,12,26,21+(n%2)*4,'#b04215');
    rect(-79,-16,158,20,8,'#ffdc81');
    rect(-85,-72,170,65,[60,60,14,14],'#f8a236');
    for(let n=0;n<16;n++) oval(Math.sin(n*1.8)*58,-24-(n%4)*11,5,2,cream,n);
  } else if (type==='wrap') {
    c.rotate(.42);
    rect(-53,-53,106,152,25,'#d89956');
    for (let i=0;i<21;i++) oval(Math.sin(i*1.8)*41,-50-(i%3)*14,16,13,['#58943f','#bd4927','#ebbd69','#915431'][i%4]);
    rect(-49,-48,98,146,20,'#ffe2aa');
    for(let n=0;n<4;n++) rect(-26,-34+n*16,56,6,3,'#cc8f49');
    rect(-52,29,104,57,4,p.brand);
    rect(-35,53,70,9,4,p.accent);
  } else {
    if (type==='fries') {
      for(let i=-6;i<=6;i++) {
        c.save(); c.rotate(i*.055);
        rect(9*i-7,-76-13*Math.sin(i),16,120,2,i%2?'#ffd35e':'#f2a324');
        c.restore();
      }
    } else {
      for(let i=0; i<36; i++) {
        const a=i*2.4, r=Math.sqrt(i)*11, x=r*Math.cos(a), y=r*Math.sin(a)*.53-20;
        if (type==='bowl') oval(x,y,20,13,['#fbe1a6','#8faf35','#d5552a','#ac4e23'][i%4],a);
        else {
          oval(x,y,21,22,type==='falafel'?'#a25426':'#d26317',a);
          oval(x-4,y-6,13,11,'#ffad39',a);
          oval(x+9,y-6,3,3,'#ffc860');
        }
      }
    }
    rect(-80,-5,160,84,[5,5,48,48],p.brand);
    rect(-85,-6,170,14,6,cream);
    for (let i=-1;i<=1;i++) oval(i*24,39,7,7,p.accent);
  }
  c.restore();
}

function art(k,p) {
  const zh = k.lang==='zh';
  function panel(x,y,z,w,h,yaw,width,draw) {
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=Math.round(width*h/w);
    draw(canvas.getContext('2d'),width,canvas.height);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;
    const board=new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({map,toneMapped:false}));
    board.position.set(x,y,z);
    board.rotation.y=yaw;
    if (p===shops.coco && yaw===0) board.userData.teaMenu=true;
    k.group.add(board);
  }
  function type(c,text,x,y,size,col,maxWidth) {
    c.fillStyle=col;
    c.font='bold '+size+'px Arial, sans-serif';
    c.fillText(text,x,y,maxWidth);
  }
  panel(0,2.42,-3.81,6.48,1.08,0,1800,(c,w,h)=>{
    c.fillStyle=p.ink; c.fillRect(0,0,w,h);
    p.items.forEach(([en,cn,dish],i)=>{
      c.save(); c.translate(i*600,0);
      c.fillStyle=cream; c.fillRect(6,5,588,h-10);
      c.fillStyle=p.accent; c.beginPath(); c.arc(159,151,118,0,pi*2); c.fill();
      drawDish(c,dish,157,156,.95,p);
      type(c,'0'+(i+1)+'   /   '+p.line,299,79,21,p.brand,265);
      type(c,zh?cn:en,299,151,41,p.ink,270);
      type(c,zh?en:cn,300,202,26,p.ink,266);
      c.fillStyle=p.brand; c.fillRect(300,233,77,7);
      c.restore();
    });
  });
  for(const side of [-1,1]) {
    const yaw=-side*pi/2;
    k.box(side*4.93,2.15,1.96,4.62,1.98,.09,p.wood,yaw);
    panel(side*4.88,2.15,1.96,4.53,1.89,yaw,1120,(c,w,h)=>{
      c.fillStyle=side<0?p.ink:p.brand; c.fillRect(0,0,w,h);
      c.fillStyle=p.accent; c.beginPath(); c.arc(831,226,264,0,pi*2); c.fill();
      for(let i=0; i<9; i++) {
        c.fillStyle=cream; c.beginPath(); c.arc(58+i*40,78,i%2?5:10,0,2*pi); c.fill();
      }
      type(c,side<0?p.name:p.slogan[+zh],48,244,97,cream,492);
      type(c,p.line,51,310,29,cream,455);
      drawDish(c,p.items[side<0?0:1][2],848,251,1.93,p);
    });
  }
}

export function milkTea(k,x,y,z,i) {
  const pearl='#3f2825';
  k.cyl(x,y+.11,z,.079,.056,.22,['#daab75','#f9b43a','#ba9bd6'][i],24);
  k.cyl(x,y+.222,z,.083,.083,.012,cream,24);
  k.cyl(x,y+.229,z,.077,.077,.005,'#ee6823',24);
  k.cyl(x+.014,y+.275,z,.008,.008,.11,pearl,8).rotation.z=-.16;
  for(let j=0;j<15;j++) {
    const a=j*2.4;
    k.ball(x+.055*Math.cos(a),y+.016+.019*(j%3),z+.055*Math.sin(a),.013,.013,.013,pearl);
  }
  k.ball(x,y+.137,z+.067,.039,.039,.008,'#f36a20');
  for(const dx of [-.013,.013]) k.ball(x+dx,y+.144,z+.075,.004,.006,.003,cream);
}

function meal(k,id,x,y,z,i) {
  if(id==='coco') return milkTea(k,x,y,z,i);
  const tomato='#bd3c23', lettuce='#84a146', toast='#df8835';
  if(id==='reginos') {
    k.cyl(x,y+.008,z,.216,.21,.016,steel,32);
    k.cyl(x,y+.034,z,.2,.198,.038,toast,32);
    k.cyl(x,y+.055,z,.18,.18,.008,'#ffcf73',32);
    for(let n=0;n<14;n++) {
      const a=n*2.4, r=Math.sqrt(n)*.041;
      k.cyl(x+r*Math.cos(a),y+.061,z+r*Math.sin(a),.024,.024,.006,
        i===0||n%2?tomato:i===1?cream:lettuce,10);
    }
  } else if(id==='osmows') {
    k.cyl(x,y+.05,z,.15,.095,.10,cream,24);
    k.cyl(x,y+.099,z,.14,.14,.006,'#ebc377',24);
    for(let n=0;n<24;n++) {
      const a=n*2.4, r=Math.sqrt(n)*.024;
      k.ball(x+r*Math.cos(a),y+.127-r*.12,z+r*Math.sin(a),.027,.02,.025,
        ['#904124',lettuce,tomato,'#e9d194'][n%4]);
    }
  } else if(i===2) {
    k.box(x,y+.067,z,.16,.134,.075,'#d54022');
    for(let n=0;n<15;n++)
      k.box(x+(n%5-2)*.028,y+.156+.015*Math.sin(n),z+.02*(n%3-1),.017,.13,.017,'#ffce5b').rotation.z=.14*(2-n%5);
  } else if((id==='popeyes')===(i===0)) {
    k.cyl(x,y+.026,z,.104,.093,.052,toast);
    k.ball(x,y+.051,z,.115,.018,.11,lettuce);
    k.ball(x,y+.086,z,.111,.037,.102,'#ae471e');
    k.ball(x,y+.11,z,.096,.016,.092,cream);
    k.ball(x,y+.143,z,.101,.042,.102,'#f5a646');
  } else {
    k.cyl(x,y+.085,z,.138,.102,.17,cream,24);
    k.cyl(x,y+.094,z,.131,.112,.078,tomato,24);
    for(let j=0;j<8;j++)
      k.ball(x+.08*Math.sin(j*2.4),y+.18+.018*(j%3),z+.08*Math.cos(j*2.4),.062,.052,.058,j%2?toast:'#b95419');
  }
}

function kitchen(k,p,id) {
  const {box,cyl,ball}=k;
  // Rear cabinets and tiled backsplash, visible through the pass.
  box(0,.52,-5.47,8.6,1.04,.92,steel);
  box(0,1.05,-5.45,8.68,.05,.99,cream);
  for(let n=-5;n<=5;n++){
    box(n*.77,.55,-4.996,.74,.9,.03,cream);
    box(n*.77,.9,-4.962,.31,.026,.05,dark);
  }
  for(let j=0;j<9;j++) box(0,1.23+j*.235,-5.927,9.8,.222,.025,j%2?cream:p.wall);
  for(const side of [-1,1]) {
    box(side*4.1,1.94,-5.48,1.32,.07,.79,p.wood);
    box(side*4.1,2.66,-5.48,1.32,.07,.79,p.wood);
    for(let j=0;j<5;j++) {
      const x=side*(3.62+j*.237);
      for(const y of [1.98,2.70]) {
        cyl(x,y+.167,-5.26,.089,.089,.334,j%2?p.ink:p.brand);
        cyl(x,y+.337,-5.26,.095,.095,.022,p.wood);
        cyl(x,y+.14,-5.26,.09,.09,.12,cream);
      }
    }
  }
  if(id==='coco') {
    for(let j=0;j<4;j++) {
      const x=-2.98+j*.6;
      cyl(x,1.18,-5.37,.18,.18,.2,dark);
      cyl(x,1.53,-5.37,.24,.24,.58,j%2?steel:'#575355',24);
      cyl(x,1.834,-5.37,.184,.25,.058,dark);
      box(x,1.38,-5.11,.065,.127,.14,dark);
      box(x,1.57,-5.123,.26,.12,.025,cream);
    }
    // Pumps and sealing machine with its film reel.
    for(let j=0;j<6;j++) {
      const x=-.65+j*.193;
      cyl(x,1.24,-5.2,.07,.072,.32,['#dc8730','#9b4828','#c35a42'][j%3]);
      cyl(x,1.42,-5.2,.022,.071,.065,'#d9b66f');
      cyl(x,1.50,-5.2,.012,.012,.12,steel);
      box(x,1.556,-5.15,.025,.023,.113,cream);
    }
    box(1.3,1.4,-5.48,.62,.65,.33,p.brand);
    box(1.3,1.654,-5.27,.62,.17,.42,dark);
    box(1.3,1.13,-5.24,.62,.09,.5,steel);
    cyl(1.3,1.91,-5.49,.198,.198,.2,cream,24).rotation.z=pi/2;
    cyl(1.3,1.91,-5.49,.066,.066,.217,dark).rotation.z=pi/2;
    for(let j=0;j<3;j++) cyl(2.06+.34*j,1.36,-5.32,.116,.078,.57,cream);
  } else if(id==='reginos') {
    for(const y of [1.26,1.68]){
      box(-1.7,y,-5.38,2.89,.411,.86,steel);
      box(-1.7,y,-4.939,2.64,.245,.04,dark);
      box(-1.7,y,-4.91,2.4,.17,.025,'#ea822c');
      box(-1.7,y+.145,-4.86,2.37,.032,.085,steel);
    }
    for(let i=0;i<3;i++) for(let j=0;j<5+i*2;j++) {
      box(.66+i*.94,1.115+j*.071,-5.45,.70,.067,.68,cream);
      box(.66+i*.94,1.12+j*.071,-5.104,.66,.026,.018,p.brand);
    }
  } else if(id==='osmows') {
    for(let n=0;n<7;n++) {
      const x=.04+n*.48;
      box(x,1.14,-5.33,.45,.13,.59,steel);
      box(x,1.211,-5.33,.4,.023,.53,['#a1aa48','#b3341c',cream,'#734159'][n%4]);
    }
  } else {
    // Heated shelves and lidded cartons.
    box(-1.73,1.50,-5.77,3.12,.82,.1,dark);
    for(const y of [1.14,1.52]) {
      box(-1.73,y,-5.37,3.13,.047,.78,steel);
      box(-1.73,y+.303,-5.41,3.04,.027,.48,'#ffc454');
      for(let m=0;m<21;m++) ball(-3.13+m*.14,y+.083,-5.29,.087,.078,.105,m%2?'#ba511d':'#df882c');
    }
    for(let i=0;i<5;i++)for(let j=0;j<3;j++){
      box(.32+i*.56,1.16+j*.188,-5.32,.462,.166,.461,cream);
      box(.32+i*.56,1.23+j*.188,-5.32,.474,.044,.468,p.brand);
    }
  }
}

function shopFinish(k,p,id) {
  const {box,ball,cyl}=k;
  if(id==='reginos') {
    // Striped shop awning, a two-tier slice case and a tiled dado.
    for(let n=-9;n<=9;n++) {
      const color=n%2 ? p.brand : cream;
      const x=n*.412;
      box(x,3.49,-2.24,.413,.067,.98,color).rotation.x=.44;
      box(x,3.226,-1.796,.413,.124,.066,color);
      ball(x,3.169,-1.795,.206,.109,.034,color);
    }
    box(0,3.47,-1.737,3.85,.604,.074,p.ink);
    k.sign(0,3.469,-1.693,3.75,.552,p.name,p.ink,cream);
    for(let row=0;row<4;row++) for(let j=-17;j<=17;j++)
      box(j*.216,.209+row*.205,-1.911,.212,.202,.034,(j+row)%2 ? cream : p.ink);
    for(const y of [1.106,1.407,1.723]) {
      box(.994,y,-2.301,2.06,.046,.765,steel);
      box(.994,y-.017,-1.922,2.05,.048,.037,p.ink);
      if(y<1.7) for(let i=0;i<3;i++) meal(k,id,.38+i*.62,y+.024,-2.287,i);
    }
    for(const x of [0,1.99]) for(const z of [-1.97,-2.622]) box(x,1.413,z,.035,.61,.046,p.ink);
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(1.97,.61),
      new THREE.MeshBasicMaterial({color:'#bbebf6',transparent:true,opacity:.135,depthWrite:false}));
    glass.position.set(.996,1.412,-1.936);
    k.group.add(glass);
  } else if(id==='osmows') {
    // Deep green geometric tile and brass trim. Bring the spits into the window.
    box(0,.521,-1.918,7.55,.856,.045,p.seat);
    for(let n=-9;n<=9;n++){
      box(n*.389,.51,-1.893,.267,.267,.014,p.accent).rotation.z=pi/4;
      box(n*.389,.51,-1.884,.226,.226,.013,p.ink).rotation.z=pi/4;
    }
    for(const side of [-1,1]) for(let n=0;n<5;n++){
      box(side*(2.17+n*.337),3.374,-2.399,.21,.21,.035,p.accent).rotation.z=pi/4;
    }
    for(const x of [-3.15,-2.46]) {
      box(x,1.578,-3.208,.658,1.144,.092,dark);
      for(let i=-2;i<=2;i++) box(x+i*.119,1.562,-3.147,.051,.91,.044,'#fa753e');
      cyl(x,1.55,-2.881,.022,.022,1.152,steel);
      cyl(x,1.075,-2.881,.295,.295,.051,steel);
      for(let i=0;i<15;i++) cyl(x,1.212+i*.049,-2.88,.142+i*.008,.14+i*.008,.052,i%2?'#984d27':'#cf753c');
    }
  } else if(id==='popeyes') {
    // White mortar and alternating lengths of terracotta brick.
    box(0,.516,-1.921,7.53,.837,.039,cream);
    for(let row=0;row<5;row++) for(let j=0;j<18;j++){
      const x=(j-8.5)*.4+(row%2-.5)*.20;
      box(x,.192+row*.163,-1.908,.389,.151,.053,['#ad4326','#b85028','#de6638'][(row*7+j)%3]);
    }
    for(const y of [3.097,3.696]) for(let n=-16;n<=16;n++)
      ball(.232*n,y,-2.391,.031,.031,.03,'#fff6c5');
    for(const side of [-1,1]) for(let i=0;i<7;i++)
      box(side*(1.8+i*.31),3.394,-2.408,.132,.487,.032,i%2 ? p.accent : cream).rotation.z=side*.28;
  } else {
    box(0,.52,-1.925,7.55,.854,.054,p.accent);
    for(let n=-17;n<=17;n++) box(n*.207,.182,-1.898,.095,.152,.033,p.ink).rotation.z=-.61;
    for(const side of [-1,1]) for(let j=0;j<4;j++)
      box(side*(2.27+j*.369),3.392,-2.395,.135,.46,.058,p.accent).rotation.z=-side*.55;
    // Numbered pickup shelves.
    box(2.87,1.539,-2.672,1.501,.977,.058,p.ink);
    for(let j=0;j<3;j++) box(2.87,1.075+j*.482,-2.382,1.5,.051,.681,p.ink);
    for(const x of [2.15,2.87,3.59]) box(x,1.555,-2.382,.041,1.01,.681,p.ink);
    for(let j=0;j<4;j++) {
      const x=2.51+j%2*.72, y=1.302+Math.floor(j/2)*.482;
      box(x,y,-2.42,.31,.372,.242,'#c6985a');
      k.sign(x,y,-2.28,.196,.168,'0'+(j+1),p.brand,cream);
    }
  }
}

function counter(k,p,id) {
  const {box,cyl,sign}=k;
  // Keep the entire kitchen out of walkable space, including the staff gates.
  k.block(0,-3.95,10,4.1);
  k.shadow(0,-2.4,8.67,1.61);
  box(0,.5,-2.4,7.45,1,.90,p.ink);
  box(0,.531,-2.396,7.56,.885,.93,p.wood);
  box(0,1.012,-2.40,7.6,.076,1,cream);
  if(id==='coco') {
    for(let i=-32;i<=32;i++) box(i*.115,.52,-1.917,.074,.81,.045,p.wood);
  } else shopFinish(k,p,id);
  box(0,.928,-1.901,7.55,.031,.04,p.brand);
  box(0,.108,-1.908,7.55,.032,.04,p.ink);
  for(const side of [-1,1]){
    box(side*4.395,.475,-2.47,1.19,.95,.093,p.wood);
    box(side*4.395,.965,-2.47,1.20,.052,.105,p.ink);
    box(side*3.78,1.88,-2.74,.13,3.74,.28,p.wood);
  }
  // Soffit and suspended menu lightbox. The lettering stays clear of the lamps.
  const fascia=['osmows','super-chicken'].includes(id) ? p.ink : p.brand;
  box(0,3.373,-3.24,7.9,.795,1.65,fascia);
  box(0,3.005,-3.23,7.95,.083,1.74,p.ink);
  box(0,2.962,-2.54,7.71,.027,.09,'#fff3c7');
  box(0,2.42,-3.91,6.58,1.17,.173,p.ink);
  const brandWidth=id==='coco'?1.87:id==='popeyes'?2.69:3.57;
  if(id!=='reginos') sign(0,3.393,-2.397,brandWidth,id==='coco' ? .608 : .58,p.name,fascia,'#ffffff');
  if(id==='coco') for(const side of [-1,1]) {
    const x=side*2.95;
    for(let i=-1;i<=1;i++) k.ball(x+i*.182,3.374,-2.405,.058,.058,.025,cream);
  }
  sign(0,.531,-1.863,2.035,.46,p.line,p.ink,cream);
  const zh=k.lang==='zh';
  sign(-2.53,.535,-1.875,1.27,.33,zh?'点单':'ORDER',p.brand,'white');
  sign(2.53,.535,-1.875,1.27,.33,zh?'取餐':'PICK UP',p.brand,'white');
  // Swivel terminal, card reader, sample tray and a paper bag.
  box(-1.30,1.075,-2.35,.38,.05,.25,dark);
  cyl(-1.30,1.19,-2.35,.035,.035,.22,steel);
  box(-1.30,1.37,-2.33,.58,.36,.064,dark).rotation.x=-.105;
  sign(-1.30,1.37,-2.266,.51,.282,p.name,p.ink,cream);
  box(-.84,1.116,-2.11,.156,.095,.189,dark).rotation.x=.28;
  box(-.84,1.174,-2.13,.131,.011,.089,'#8bc6be').rotation.x=.28;
  if(id!=='reginos') {
    box(.99,1.071,-2.248,1.63,.042,.593,p.ink);
    for(let j=0;j<3;j++) meal(k,id,.48+j*.51,1.092,-2.236,j);
  }
  if(id==='super-chicken') return;
  box(2.615,1.259,-2.364,.316,.418,.214,'#ddae72');
  box(2.615,1.471,-2.364,.276,.013,.181,'#9b704a');
  for(const dx of [-.075,.075]) box(2.615+dx,1.52,-2.36,.015,.13,.015,p.ink);
  box(2.615,1.58,-2.36,.16,.015,.015,p.ink);
  sign(2.615,1.25,-2.248,.255,.127,p.name,p.brand,cream);
  if(id==='osmows') return;
  cyl(-2.64,1.16,-2.38,.108,.085,.22,p.brand);
  for(let j=0;j<14;j++)
    cyl(-2.64+.063*Math.sin(j*2.4),1.31,-2.38+.065*Math.cos(j*2.4),.009,.009,.311,j%2?cream:p.ink,8).rotation.z=-.127*Math.sin(j*2.4);
}

function diningRoom(k,p,id) {
  const {box,cyl,block,shadow}=k;
  const pizza=id==='reginos', shawarma=id==='osmows', fast=id==='super-chicken';
  for(const side of [-1,1]) {
    const x=side*3.38;
    box(side*4.938,.536,1.91,.095,1.072,7.88,p.seat);
    box(side*4.922,1.085,1.91,.118,.038,7.92,p.ink);
    if(pizza) {
      // Opposing diner booths with piped red vinyl seats.
      for(const z of [.45,3.29]) {
        block(x,z,2.14,2.45);
        shadow(x,z,2.8,3.4);
        for(const dir of [-1,1]) {
          box(x,.213,z+dir*.918,2.03,.398,.592,p.ink);
          box(x,.463,z+dir*.918,2.14,.152,.646,p.seat);
          box(x,.763,z+dir*1.138,2.143,.709,.197,p.seat);
          box(x,1.117,z+dir*1.138,2.151,.038,.201,cream);
          for(let j=-4;j<=4;j++) box(x+j*.23,.795,z+dir*1.033,.205,.519,.077,'#af3c2b');
          cyl(x+dir*.57,.38,z,.048,.061,.76,steel);
        }
        box(x,.763,z,1.95,.069,.956,cream);
        box(x,.719,z,1.95,.033,.951,p.ink);
        meal(k,id,x,.798,z,side>0?0:2);
        cyl(x,3.07,z,.014,.014,1.46,p.ink);
        cyl(x,2.39,z,.116,.397,.218,p.ink,24);
        cyl(x,2.293,z,.407,.407,.056,cream,24);
      }
      for(let j=0;j<20;j++) for(let col=0;col<2;col++)
        box(side*(1.69+col*.37),.003,-1.51+j*.37,.368,.004,.368,(j+col)%2?p.ink:cream);
      box(side*3.46,3.656,1.85,2.94,.227,7.86,p.ink);
    } else if(fast) {
      // Black steel, standing counters and backless square stools.
      box(x,1.041,1.89,.813,.09,5.71,p.accent);
      box(x,.971,1.89,.75,.058,5.61,p.ink);
      block(x,1.89,.813,5.71);
      for(let j=0;j<4;j++) {
        const z=-.35+j*1.46, sx=side*2.493;
        box(x,.471,z,.19,.942,.15,p.ink);
        box(sx,.716,z,.491,.098,.493,j%2?p.accent:p.brand);
        shadow(sx,z,.88,.88);
        for(const a of [-.172,.172]) for(const b of [-.172,.172])
          box(sx+a,.34,z+b,.038,.675,.038,p.ink);
        box(sx,.238,z,.369,.035,.369,p.ink);
        block(sx,z,.5,.5);
        if(j===0) meal(k,id,x,1.086,z,side>0?1:2);
      }
      for(let j=0;j<3;j++) {
        const z=-.421+j*2.25;
        for(const dir of [-1,1]) cyl(x,3.29,z+dir*.639,.011,.011,1.02,p.ink);
        box(x,2.795,z,.185,.163,1.92,p.accent);
        box(x,2.701,z,.131,.038,1.849,cream);
      }
      for(let j=0;j<3;j++) box(side*(.82+j*.249),3.69,1.87,.114,.063,7.93,j===1?p.brand:p.accent);
    } else if(shawarma) {
      // Brass lanterns suspended over low, deep lounge seating.
      box(side*4.417,.203,1.85,.843,.405,5.98,p.ink);
      block(side*4.417,1.85,.843,5.98);
      for(let i=0;i<6;i++) {
        const z=-.636+i*.99;
        box(side*4.417,.441,z,.897,.162,.973,p.seat);
        box(side*4.791,.736,z,.135,.64,.974,p.seat);
        box(side*4.541,.738,z,.21,.454,.454,i%2?p.accent:p.brand).rotation.x=.37;
      }
      for(const z of [-.07,1.889,3.84]) {
        shadow(x,z,1.74,1.66);
        cyl(x,.359,z,.237,.436,.718,p.ink,8);
        cyl(x,.731,z,.574,.574,.065,p.accent,8);
        cyl(x,.769,z,.525,.525,.016,p.wood,8);
        block(x,z,1.16,1.16);
        meal(k,id,x,.778,z,1);
        const sx=side*2.386;
        cyl(sx,.235,z,.343,.336,.47,p.seat,12);
        cyl(sx,.385,z,.344,.344,.037,p.accent,12);
        block(sx,z,.686,.686);
        shadow(sx,z,.962,.962);
        cyl(x,3.38,z,.012,.012,.84,p.ink);
        cyl(x,2.894,z,.074,.264,.224,p.accent,6);
        cyl(x,2.545,z,.244,.244,.48,'#ffdf86',6);
        cyl(x,2.213,z,.264,.067,.207,p.accent,6);
        for(let j=0;j<6;j++) cyl(x+.245*Math.sin(j*pi/3),2.548,z+.245*Math.cos(j*pi/3),.015,.015,.49,p.ink);
      }
      for(let j=0;j<4;j++) box(side*(2.85+j*.491),3.709,1.78,.21,.171,8.14,p.ink);
    } else {
      // Family dining tables, bench seating and suspended orange drums.
      for(const z of [.44,3.411]) {
        block(x,z,2.193,2.369);
        shadow(x,z,2.97,3.38);
        box(x,.792,z,1.146,.086,2.341,p.wood);
        for(const dir of [-1,1]){
          box(x,.39,z+dir*.79,.927,.754,.098,p.ink);
          box(x+dir*.917,.472,z,.426,.115,2.277,p.brand);
          for(const dz of [-.716,.716]) box(x+dir*.917,.214,z+dz,.314,.423,.101,p.ink);
        }
        meal(k,id,x,.835,z-.57,1);
        meal(k,id,x,.835,z+.57,0);
        cyl(x,3.295,z,.016,.016,1.01,p.ink);
        cyl(x,2.59,z,.349,.349,.412,p.brand,24);
        cyl(x,2.429,z,.351,.351,.045,cream,24);
      }
      box(x,3.647,1.779,2.595,.275,7.94,p.brand);
      box(side*2.021,3.699,1.779,.084,.189,7.94,p.accent);
    }
    k.plant(side*3.7,5.329,1.04);
    block(side*3.7,5.329,.62,.62);
  }
  if(shawarma||pizza) for(let j=0;j<6;j++)
    box(0,3.637,-1.45+j*1.367,9.97,.17,.149,shawarma?p.wood:'#68402e');
}

function teaRoom(k,p) {
  const {box,cyl,ball,block,shadow}=k;
  for(const side of [-1,1]) {
    // Brass-trimmed wainscot and ribbed uprights frame the wall graphics.
    box(side*4.944,.545,1.94,.089,1.09,7.92,p.wood);
    box(side*4.918,1.083,1.94,.118,.044,7.92,p.ink);
    for(const z of [-.89,4.84]) for(let j=-3;j<=3;j++)
      box(side*4.93,2.42,z+j*.125,.105,2.66,.072,p.wood);
    const bar=side>0;
    const count=bar?4:3;
    if(bar) {
      box(4.46,1.018,1.94,.94,.081,5.61,p.wood);
      box(4.46,.94,1.94,.91,.075,5.59,p.ink);
      for(const z of [-.68,1.94,4.56]) box(4.52,.464,z,.78,.92,.066,p.ink);
      block(4.5,1.94,1,5.66);
    } else {
      box(side*4.51,.215,1.94,.79,.40,5.74,p.ink);
      box(side*4.78,.774,1.94,.19,.623,5.74,p.seat);
      for(let i=-4;i<=4;i++) {
        box(side*4.416,.46,1.94+i*.637,.738,.127,.626,p.seat);
        box(side*4.728,.791,1.94+i*.637,.155,.534,.623,p.seat);
      }
      block(side*4.51,1.94,.91,5.76);
    }
    for(let i=0;i<count;i++){
      const z=bar?-.22+i*1.44:.04+i*1.9;
      const x=side*(bar?3.55:2.535);
      const tableX=side*(bar?4.37:3.42);
      const top=bar?1.06:.775;
      if(!bar) {
        shadow(tableX,z,1.61,1.55);
        cyl(tableX,.032,z,.284,.322,.064,p.ink);
        cyl(tableX,.386,z,.07,.07,.704,p.ink);
        cyl(tableX,.712,z,.523,.504,.055,p.wood,32);
        cyl(tableX,.751,z,.527,.527,.048,cream,32);
        block(tableX,z,1.046,1.046);
      }
      const height=bar ? .745 : .475;
      shadow(x,z,.875,.824);
      cyl(x,.033,z,.235,.257,.066,p.ink);
      cyl(x,height/2,z,.044,.044,height-.035,p.ink);
      cyl(x,height-.075,z,.284,.252,.076,p.wood,24);
      cyl(x,height-.009,z,.252,.263,.077,p.seat,24);
      if(bar) {
        cyl(x,.251,z,.16,.16,.028,steel);
      } else {
        for(const dz of [-.166,.166]) cyl(x-side*.225,.63,z+dz,.022,.022,.44,p.ink,8);
        box(x-side*.225,.816,z,.075,.232,.482,p.wood);
      }
      block(x,z,.569,.569);
      if(i===(bar?2:1)) milkTea(k,tableX,top,z,side>0?2:0);
      else {
        box(tableX,top+.061,z,.157,.122,.131,p.ink);
        box(tableX,top+.139,z,.131,.032,.024,cream);
      }
      // Fine black cords, ceramic shades and warm globe lamps.
      const dx=side*(bar?3.69:3.32);
      const y=2.437+(i%2 ? .19 : 0);
      cyl(dx,(3.8+y)/2,z,.011,.011,3.8-y,p.ink,8);
      cyl(dx,3.74,z,.088,.088,.105,p.ink);
      cyl(dx,y+.16,z,.06,.062,.135,p.wood);
      ball(dx,y,z,.212,.219,.212,'#fff0c6');
      cyl(dx,y+.124,z,.105,.197,.077,p.brand,24);
    }
    k.plant(side*3.87,5.353,1.02);
    block(side*3.87,5.353,.67,.67);
    k.plant(side*3.385,-1.342,.94);
    block(side*3.385,-1.342,.56,.56);
    box(side*3.576,3.734,1.819,2.21,.113,7.72,p.wood);
    for(let j=-4;j<=4;j++) box(side*3.576+j*.247,3.635,1.819,.087,.132,7.72,p.wood);
    box(side*2.316,3.736,1.819,.101,.073,7.72,'#fff1c4');
  }
}

export function buildShop(k,id) {
  const p=shops[id];
  k.room(p.floor,p.wall,id==='super-chicken'?p.ink:'#f9f1e2');
  kitchen(k,p,id);
  counter(k,p,id);
  if(id==='coco') teaRoom(k,p);
  else diningRoom(k,p,id);
  art(k,p);
}
