// Walkable illustrations, not measured floor plans. All coordinates are in metres.
// Width, depth, height, entry X/Z and initial camera yaw/pitch (radians).
export const campusSizes = {
  pool:    [40,62,11,   10,28.5, .49,-.07],
  court:   [24,38,10,  8.6,16.5, .91, .04],
  atrium:  [24,18,6.8, 2.6, 5.6, .24, .02],
  library: [16,18,4.1, -.8, 6.8,-.07,-.04],
  lecture: [15,16,4.5,   0, 6.5,   0, .04],
  study:   [16,15,4.8, 1.2, 5.8, .18,-.03],
  lab:     [16,17,4.3, .96, 6.38, .23,-.09],
  dining:  [23,24,6.5,  .4, 8.6, .15, .03],
};

const navy=0x153456, blue=0x1472a5, sea=0x249b99, sky=0x8accd6, ink=0x273342;
const milk=0xfffbec, brass=0xe6a84d, oak=0xc68b55, maple=0xe3b77c, walnut=0x845234;
const steel=0x93a7ac, coral=0xd75539, paper=0xe3ebed, dark=0x16252e;
const sides=[-1,1], pi=Math.PI;
const label=(k,en,zh)=>k.lang==='zh'?zh:en;

function greenery(k,x,z,scale=1) {
  k.plant(x,z,scale);
  k.block(x,z,.52*scale,.52*scale);
}

function pendant(k,x,z,ceiling,base,r,color) {
  k.cyl(x,(ceiling+base)/2,z,.015,.015,ceiling-base,ink,8);
  k.cyl(x,base+.12,z,r*.35,r,.24,color,24);
  k.cyl(x,base,z,r*.94,r*.94,.028,0xffefbe,24);
}

// A strip of seats at the side of a sports hall, divided by concrete aisles.
function stands(k,x,z,side,rows,bays) {
  const length=bays*4.2;
  k.block(x+side*rows*.45,z,rows*.9,length);
  for(let i=0;i<rows;i++) {
    const y=(i+1)*.4, sx=x+side*(i+.5)*.9;
    k.box(sx,y/2,z,.9,y,length,0xb9c5ca);
    k.box(sx-side*.45,y-.06,z,.02,.09,length,brass);
    for(let b=0;b<bays;b++) {
      const cz=z+(b-(bays-1)/2)*4.2, seat=[blue,navy,sea,blue][(i+b)%4];
      k.box(sx,y+.18,cz,.19,.36,3.23,ink);
      for(let j=-2;j<=2;j++) {
        k.box(sx,y+.39,cz+j*.65,.48,.09,.57,seat);
        k.box(sx+side*.22,y+.61,cz+j*.65,.08,.43,.57,seat);
      }
    }
  }
}

function rafters(k,w,d,h) {
  for(let z=-d/2+3;z<=d/2-2;z+=6) {
    for(const y of [h-.5,h-1.5]) k.box(0,y,z,w,.14,.23,steel);
    for(let i=0;i<w/2;i++)
      k.box(-w/2+1+2*i,h-1,z,2.24,.085,.14,steel).rotation.z=(i%2?1:-1)*.46;
    for(const s of sides) {
      k.box(s*(w/2-.24),(h-1.5)/2,z,.47,h-1.5,.52,paper);
      k.block(s*(w/2-.24),z,.47,.52);
    }
  }
}

function pool(k) {
  k.room(0xd6dfe1,0xc4d8dd,0xf6f8f8);
  rafters(k,40,62,11);
  stands(k,-15,0,-1,5,10);
  k.box(0,4.15,-30.89,39.5,6.7,.12,navy);
  k.sign(0,5.03,-30.76,17,3.22,'TORONTO  •  PAN AM\nAQUATICS',navy,milk);
  k.sign(13,4.72,-30.73,6,3.55,'50 m\n00:00.00',dark,0xffca4f);
  for(let z=-21;z<=21;z+=6) {
    k.box(19.91,4.1,z,.1,7.2,5.44,blue);
    for(let i=0;i<5;i++) k.box(19.83,2+i*.63,z,.08,.21,5.42,i===4?sky:sea);
    k.box(17.7,.42,z,.65,.13,3.8,oak);
    for(const s of sides) k.box(17.7,.19,z+1.52*s,.42,.38,.18,steel);
    k.block(17.7,z,.65,3.8);
  }

  // The pool edge is one continuous obstacle. Dark T marks, flecks of light
  // and alternating floats make the lane spacing legible from deck height.
  k.block(0,0,25.2,50.2);
  k.box(0,.015,0,25.7,.03,50.7,milk);
  k.box(0,.033,0,25,.01,50,0x1aabc7);
  for(const s of sides) {
    k.box(12.81*s,.017,0,.18,.034,50.7,steel);
    k.box(0,.017,25.41*s,25.8,.034,.12,steel);
  }
  for(let n=0;n<10;n++) {
    const x=(n-4.5)*2.5;
    k.box(x,.042,0,.23,.01,46,0x126b96);
    for(const s of sides) {
      k.box(x,.042,s*23,1,.01,.23,0x126b96);
      const z=s*25.38;
      k.block(x,z,.76,.79);
      k.box(x,.32,z,.46,.64,.55,steel);
      k.box(x,.69,z,.74,.12,.77,milk);
      k.box(x,.77,z,.68,.04,.73,blue);
      k.box(x,.85,z+s*.24,.57,.14,.12,sky).rotation.x=s*.52;
      k.sign(x,.38,z+s*.29,.42,.42,String(n),milk,navy,s===1?0:pi);
    }
    for(let j=0;j<44;j++) {
      const wave=Math.sin(j*38+n*24.73);
      k.box(x+wave*.81,.054,-24.5+j*1.13+wave*.23,.42+wave*.27,.01,.046,
        j%3?0x66cddc:0x9ee8ed,wave*.26);
    }
  }
  for(let n=0;n<=10;n++) {
    const x=(n-5)*2.5, color=[0,10].includes(n)?sea:n>=4&&n<=6?0xffd244:blue;
    for(let j=0;j<50;j++) {
      const c=(j<5||j>=45)?coral:j%5===4?milk:color;
      k.cyl(x,.101,j-24.5,.075,.075,.98,c,8).rotation.x=pi/2;
    }
  }
  for(const z of [-20,20]) {
    for(const s of sides) {
      k.cyl(s*13,1.42,z,.043,.043,2.84,steel);
      k.block(s*13,z,.12,.12);
    }
    k.box(0,2.78,z,26,.022,.024,navy);
    for(let i=-15;i<=15;i++)
      k.cyl(i*.83,2.56,z,.33,0,.44,i%2?milk:navy,3).scale.z*=.06;
  }
}

function arc(k,x,z,r,from,to,y,color) {
  const count=Math.ceil((to-from)*r/.3), step=(to-from)/count;
  for(let i=0;i<count;i++) {
    const a=from+step*(i+.5);
    k.box(x+Math.sin(a)*r,y,z+Math.cos(a)*r,r*step+.012,.008,.054,color,a);
  }
}

function hoop(k,s) {
  const z=s*12.8;
  k.box(0,3.6,z,1.82,1.08,.08,0x9bc4cf);
  for(const edge of sides) {
    k.box(edge*.9,3.6,z,.052,1.1,.13,milk);
    k.box(0,3.6+edge*.54,z,1.82,.052,.13,milk);
    k.box(edge*.29,3.28,z-.06*s,.035,.45,.034,milk);
    k.box(0,3.28+edge*.22,z-.06*s,.59,.035,.034,milk);
    k.box(.35*edge,6.74,z+s*.4,.095,5.7,.11,ink);
    k.box(.35*edge,3.92,z+s*.27,.095,.1,.56,ink);
  }
  k.box(0,3.05,z-s*.12,.14,.08,.23,coral);
  // Two concentric sections of cord and a tapered net.
  const rz=z-s*.42;
  for(let i=0;i<16;i++) {
    const a=i*pi/8, sn=Math.sin(a), cs=Math.cos(a);
    k.box(.23*sn,3.05,rz+.23*cs,.1,.035,.036,coral,a);
    k.box(.142*sn,2.64,rz+.142*cs,.06,.014,.014,milk,a);
    k.box(.186*sn,2.84,rz+.186*cs,.013,.42,.013,milk,a).rotation.set(.21,a,0,'YXZ');
  }
}

function ballRack(k,x,z) {
  k.block(x,z,.62,1.58);
  k.shadow(x,z,1.38,2.43);
  for(const s of sides) {
    k.box(x,.536,z+s*.75,.047,1.018,.047,ink);
    k.box(x,.071,z+s*.75,.594,.078,.056,ink);
    for(const y of [.309,.636,.963]) k.box(x+s*.098,y,z,.035,.035,1.53,steel);
  }
  for(const y of [.403,.731,1.058]) for(let i=-2;i<=2;i++) {
    const cz=z+i*.276;
    k.ball(x,y,cz,.12,.12,.12,0xcd5a25);
    k.cyl(x,y,cz,.121,.121,.008,dark);
    k.cyl(x,y,cz,.121,.121,.008,dark).rotation.x=pi/2;
  }
}

function court(k) {
  k.room(0xc89b67,0xe2e7e6,0xe8edec);
  rafters(k,24,38,10);
  stands(k,-8.8,0,-1,3,6);
  for(let i=0;i<96;i++)
    k.box((i-47.5)*.1875,.006,0,.186,.012,31,
      [maple,0xe9bc80,0xe4b173,0xeabd85,0xe6ba82][(i*i+i*7)%5]);
  for(const s of sides) {
    k.box(0,2.3,s*18.91,23,4.6,.13,navy);
    k.box(0,4.65,s*18.91,23,.12,.13,brass);
    k.sign(0,3,s*18.79,7.4,2.25,'HOME   08:00   GUEST\n00            00',dark,0xffc95f,s>0?pi:0);
    k.box(0,.018,s*11.1,4.9,.01,5.8,blue);
    for(const side of sides) {
      k.box(side*2.45,.029,s*11.1,.055,.01,5.8,milk);
      k.box(side*6.6,.029,s*12.5,.055,.01,3,navy);
    }
    k.box(0,.029,s*8.2,4.9,.01,.054,milk);
    k.box(s*7.5,.029,0,.054,.01,28,navy);
    k.box(0,.029,s*14,15,.01,.054,navy);
    const a=s>0?pi:0;
    arc(k,0,s*12.4,6.75,a-1.36,a+1.36,.03,navy);
    arc(k,0,s*8.2,1.8,a-pi/2,a+pi/2,.03,milk);
    hoop(k,s);
    for(let j=0;j<4;j++) {
      const z=s*(2+j*4.8);
      k.box(11.94,3,z,.08,5.8,3.5,j%2?blue:navy);
      k.box(11.85,1.06,z,.19,2.12,3.5,blue);
      k.block(11.85,z,.19,3.5);
    }
  }
  k.box(0,.029,0,15,.01,.054,navy);
  k.cyl(0,.035,0,1.8,1.8,.01,navy,48);
  arc(k,0,0,1.78,0,2*pi,.045,milk);
  k.sign(-11.98,5.2,0,13,2.4,'TORONTO   •   FIELD HOUSE',navy,milk,pi/2);
  for(const s of sides) ballRack(k,9.94,7.32*s);
}

function chair(k,x,z,side,color) {
  for(const dx of sides) for(const dz of sides)
    k.box(x+.186*dx,.222,z+.17*dz,.038,.444,.038,ink);
  k.box(x,.45,z,.48,.078,.46,color);
  k.box(x,.66,z+side*.21,.47,.43,.053,color).rotation.x=side*.12;
}

function cafeTable(k,x,z,color) {
  k.shadow(x,z,1.85,2.7);
  k.block(x,z,1.15,2.04);
  k.cyl(x,.027,z,.31,.33,.054,ink);
  k.cyl(x,.38,z,.052,.052,.72,steel);
  k.cyl(x,.747,z,.58,.58,.065,maple,24);
  for(const s of sides) chair(k,x,z+s*.78,s,color);
}

function kiosk(k,x,z,side,name,color,trim,menu,type) {
  const back=z-2.5*side, yaw=side===1?0:pi;
  k.block(x,z-1.49*side,6.8,4.18);
  k.box(x,1.7,back,6.7,3.4,.26,ink);
  k.box(x,3.38,z-1.4*side,6.8,.96,3.56,color);
  k.sign(x,3.38,z+.4*side,6.26,.82,name,color,milk,yaw);
  k.box(x,2.88,z-1.3*side,6.7,.075,3.24,trim);
  k.box(x,2.823,z-.13*side,5.78,.04,.096,0xfff0bf);
  for(const s of sides) k.box(x+s*3.15,1.43,z-1.5*side,.31,2.86,2.98,trim);
  for(let i=0;i<3;i++)
    k.sign(x+(i-1)*1.84*side,2.13,back+.17*side,1.76,.92,menu[i],milk,color,yaw);
  k.box(x,.5,z,6.35,1,.84,trim);
  for(let i=-19;i<=19;i++)
    k.box(x+i*.158,.5,z+.428*side,.064,.94,.035,oak);
  k.box(x,1.028,z,6.56,.106,1,milk);
  k.box(x,.135,z+.454*side,6.35,.17,.06,color);
  k.box(x+1.69,1.13,z,.34,.09,.28,ink);
  k.box(x+1.69,1.306,z,.37,.31,.09,dark).rotation.x=.28*side;
  for(let i=0;i<4;i++) {
    const cx=x+2.21+i*.15;
    k.cyl(cx,1.22,z,.062,.046,.28,i%2?color:paper);
    k.cyl(cx,1.369,z,.066,.068,.018,milk);
  }
  // Two-tier display case. Cup stacks, slices, fruit and buns distinguish the counters.
  k.box(x-.92,1.095,z,3.16,.03,.62,ink);
  for(const s of sides) k.box(x-.92+s*1.55,1.34,z,.05,.48,.61,steel);
  for(let row=0;row<2;row++) {
    const y=1.11+row*.25;
    k.box(x-.92,y+.221,z,3.16,.031,.63,steel);
    for(let j=0;j<5;j++) {
      const cx=x-.92+(j-2)*.55;
      if(type==='coffee') {
        for(let n=0;n<3;n++) k.cyl(cx,y+.032+n*.057,z,.09,.105,.06,n===2?color:milk);
      } else if(type==='pizza') {
        k.cyl(cx,y+.038,z,.215,.22,.066,maple);
        k.cyl(cx,y+.076,z,.186,.186,.019,brass);
        for(let i=0;i<5;i++)
          k.cyl(cx+Math.cos(i*1.257)*.12,y+.089,z+Math.sin(i*1.257)*.12,.032,.032,.01,coral,8);
      } else if(type==='juice') {
        for(let n=0;n<3;n++)
          k.ball(cx+(n-1)*.14,y+.081,z,.078,.079,.078,[brass,coral,0x99b42d][(n+row+j)%3]);
      } else {
        k.cyl(cx,y+.046,z,.138,.14,.091,walnut);
        k.cyl(cx,y+.099,z,.141,.155,.025,0x83b746);
        k.ball(cx,y+.127,z,.135,.067,.135,maple);
      }
    }
  }
}

function atrium(k) {
  k.room(0xd1d1c9,0xe3e9e9,0xf6efe2);
  kiosk(k,-7,-5.43,1,'Tim Hortons',0xab212e,walnut,label(k,['Coffee','Tea','Bakery'],['咖啡','茶饮','烘焙']),'coffee');
  kiosk(k,0,-5.43,1,'Pizza Pizza',0xde5319,ink,label(k,['Pizza','Slices','Sides'],['披萨','切片','小食']),'pizza');
  kiosk(k,7,-5.43,1,'Pool Sides Bar & Grille',navy,sea,label(k,['Grill','Burgers','Fries'],['烧烤','汉堡','薯条']),'grill');
  kiosk(k,-7,5.36,-1,'Booster Juice',0x502685,brass,label(k,['Smoothies','Juice','Fruit'],['果昔','果汁','水果']),'juice');
  for(let i=-5;i<=5;i++) {
    k.box(i*2.08,5.24,-8.86,1.91,2.42,.2,i%2?sky:sea);
    k.box(i*2.08,6.38,0,.16,.24,17.9,oak);
  }
  k.sign(0,5.14,-8.71,10.22,1.32,label(k,'SOUTH ATRIUM','南中庭'),navy,milk);
  for(const s of sides) {
    for(let i=-4;i<=4;i++) k.box(11.82*s,3.4,i*2,.32,6.8,.19,steel);
    for(const x of [4.66,8.56]) {
      cafeTable(k,x*s,-1.11,x>5?sea:coral);
      cafeTable(k,x*s,2.28,x>5?navy:sea);
      pendant(k,x*s,-1.11,6.8,2.94,.48,navy);
      pendant(k,x*s,2.28,6.8,2.65,.41,brass);
    }
    for(const z of [-3,1,4.2]) greenery(k,s*10.85,z,1.64);
    for(const offset of [0,.28,.56]) k.box(s*(1.42+offset),.01,1.75,.115,.016,14.4,offset?sea:blue);
  }
  greenery(k,4.33,6.42,1.92);
  for(const z of [-1,3]) {
    k.cyl(0,5.75,z,.03,.03,2.1,steel);
    k.ball(0,4.55,z,.35,.35,.35,0xffe9ac);
  }
}

function notebook(k,x,y,z,color) {
  k.box(x,y+.028,z,.235,.055,.308,color);
  k.box(x+.007,y+.028,z,.234,.042,.293,milk);
  k.box(x-.077,y+.058,z,.03,.006,.295,brass);
}

function laptop(k,x,z) {
  k.box(x,.804,z,.41,.024,.26,steel);
  k.box(x,.819,z-.034,.378,.01,.148,ink);
  k.box(x,.94,z-.125,.41,.27,.023,ink).rotation.x=-.14;
  k.box(x,.94,z-.111,.386,.242,.012,sky).rotation.x=-.14;
  for(let j=0;j<4;j++) k.box(x-.034,.99-j*.032,z-.108+j*.0045,.216,.009,.008,milk);
}

function bookcase(k,x,z,width,rows) {
  const height=.356*rows+.17;
  k.block(x,z,width,.53);
  k.box(x,height/2,z-.212,width,height,.074,walnut);
  for(const s of sides) k.box(x+s*(width-.07)/2,height/2,z,.07,height,.53,oak);
  k.box(x,height-.035,z,width,.07,.54,maple);
  for(let row=0;row<rows;row++) {
    const y=.103+row*.356;
    k.box(x,y,z,width,.043,.53,maple);
    const covers=[navy,coral,sea,0x60838a,ink,brass,milk,0x783c45];
    for(let i=0;i<(width-.27)/.106;i++) {
      const a=(i*13+row*7+Math.floor(x*3+z*2+200));
      const h=.203+.099*Math.abs(Math.sin(a*9.14));
      const bx=x-width*.5+.14+i*.106;
      k.box(bx,y+.022+h/2,.072+z,.098,h,.256,covers[(a+Math.floor(a/5))%covers.length]);
      if(a%3!==0) k.box(bx,y+.082,z+.202,.077,.025,.007,paper);
    }
  }
}

function library(k) {
  k.room(0x93a8a3,0xf1eadc,0xf4f0df);
  k.box(0,2,-8.92,15.9,3.96,.1,0x264746);
  k.sign(0,2.92,-8.84,7.1,1.04,label(k,'UTSC   /   LIBRARY','士嘉堡校区图书馆'),0x264746,milk);
  for(const s of sides) {
    bookcase(k,1.85*s,-8.45,3.58,5);
    bookcase(k,5.64*s,-8.45,3.58,7);
    for(let i=-3;i<=3;i++) {
      const z=i*2.45;
      k.box(7.89*s,1.9,z,.13,3.77,2.22,i%2?0x769288:0x486b64);
      k.box(7.77*s,1.92,z-1.18,.14,3.84,.14,maple);
      k.block(7.85*s,z,.25,2.45);
    }
    for(let i=0;i<4;i++) {
      const z=-5.61+3.52*i;
      bookcase(k,s*5.61,z,3.14,6);
      k.sign(s*5.61,2,z-.265,1.47,.287,(s===1?'B':'A')+'   /   0'+(i+1),navy,milk,pi);
    }
    for(const z of [-3.87,.3,4.47]) {
      const x=2.15*s;
      k.shadow(x,z,3.38,2.92);
      k.block(x,z,2.41,2.25);
      k.box(x,.753,z,2.42,.079,1.08,maple);
      for(const a of sides) {
        k.box(x+a*1.04,.357,z,.094,.714,.95,walnut);
        chair(k,x+a*.58,z+.79,1,0x345d59);
        chair(k,x+a*.58,z-.79,-1,0x345d59);
      }
      notebook(k,x-.53,.795,z+.19,coral);
      notebook(k,x+.42,.795,z-.31,navy);
      laptop(k,x+.58,z+.263);
      k.cyl(x,.838,z,.136,.163,.088,brass);
      k.cyl(x,1.027,z,.024,.024,.385,brass);
      k.box(x,1.204,z,.52,.15,.193,0x16634e);
      k.box(x,1.126,z,.484,.018,.17,0xffedbc);
      pendant(k,x,z,4.1,2.79,.34,0x33524c);
    }
    greenery(k,s*5.5,7.18,1.52);
  }
}

function lecture(k) {
  k.room(0x626b75,0xeee9e2,0xfffbf3);
  const chalk=0x23443e;
  k.box(0,2.2,-7.91,14.98,4.4,.12,walnut);
  for(let i=-41;i<=41;i++) k.box(i*.18,2.21,-7.793,.091,4.42,.096,oak);
  k.box(0,2.65,-7.625,6.12,2.83,.147,ink);
  k.box(0,2.65,-7.536,5.97,2.705,.04,milk);
  k.sign(0,3.593,-7.495,5.887,.667,label(k,'Molecular geometry','分子几何结构'),navy,milk);
  // A ball-and-stick projection of water, drawn at the 104.5° bond angle.
  const a=52.25*pi/180;
  k.ball(0,2.81,-7.437,.287,.287,.108,coral);
  for(const s of sides) {
    k.box(s*Math.sin(a)*.569,2.81-Math.cos(a)*.569,-7.467,.077,1.138,.046,steel).rotation.z=s*a;
    k.ball(s*Math.sin(a)*1.138,2.81-Math.cos(a)*1.138,-7.437,.201,.201,.104,sky);
    k.box(5.05*s,2.102,-7.628,3.71,2.367,.135,ink);
    k.sign(5.05*s,2.11,-7.54,3.58,2.24,s===1?'H — O — H\n∠ HOH = 104.5°':'H₂O\n2 H  +  1 O',chalk,milk);
    k.box(5.05*s,.944,-7.51,3.75,.067,.158,steel);
    for(let i=0;i<7;i++) {
      const z=-6.3+i*2.12;
      k.box(7.41*s,2.29,z,.13,3.62,1.93,i%2?0x5f788e:0x42637a);
      k.box(7.319*s,3.6,z,.11,.109,1.61,milk);
    }
    for(let row=0;row<5;row++) {
      const x=3.44*s, z=-3.28+row*1.78;
      k.block(x,z+.31,4.76,1.31);
      k.shadow(x,z+.35,5.4,2.56);
      k.box(x,.748,z,4.76,.09,.539,maple);
      k.box(x,.48,z-.212,4.64,.461,.085,oak);
      for(const side of sides) k.box(x+side*2.2,.36,z,.072,.72,.42,ink);
      for(let j=-2;j<=2;j++) {
        const cx=x+.914*j;
        chair(k,cx,z+.647,1,(row+j)%3===0?navy:blue);
        if((row+j)%4===0) notebook(k,cx,.793,z,brass);
      }
      if(row===2 || row===4) laptop(k,x-.914,z);
    }
  }
  k.block(0,-7.785,15,.44);
  k.block(-3.57,-5.67,1.6,.83);
  k.box(-3.57,.508,-5.67,1.45,1.016,.73,navy);
  k.box(-3.57,1.078,-5.67,1.6,.124,.83,maple);
  k.sign(-3.57,.709,-5.29,1.02,.453,'IC',navy,milk);
  k.cyl(-3.03,1.293,-5.71,.015,.015,.31,ink);
  k.ball(-3.03,1.463,-5.71,.032,.063,.032,dark);
  k.cyl(0,4.26,.36,.049,.049,.48,steel);
  k.box(0,3.951,.36,.66,.178,.368,paper);
  k.cyl(.158,3.95,.165,.067,.067,.113,ink).rotation.x=pi/2;
}

function sofa(k,x,z,color) {
  k.shadow(x,z,3.9,1.95);
  k.block(x,z,3.13,1.02);
  k.box(x,.215,z,3.05,.299,.885,walnut);
  k.box(x,.633,z-.411,2.963,.683,.227,color).rotation.x=-.098;
  for(let i=-1;i<=1;i++) k.box(x+i*.894,.435,z+.071,.877,.175,.817,color);
  for(const s of sides) {
    k.box(x+1.448*s,.432,z,.205,.495,.96,color);
    k.box(x+s*1.071,.743,z-.119,.43,.425,.173,s===1?brass:milk).rotation.z=s*.214;
  }
}

function discussionIsland(k,x,z,color) {
  k.box(x,.011,z,4.31,.022,3.92,0xc59d75);
  k.box(x,.025,z,4.11,.011,3.72,0xe2c39b);
  sofa(k,x,z-1.35,color);
  k.block(x,z,2,.874);
  k.box(x,.433,z,2,.098,.874,maple);
  for(const s of sides) {
    k.box(x+.784*s,.198,z,.091,.396,.699,walnut);
    k.block(x+s*.884,z+1.216,.817,.817);
    k.cyl(x+s*.884,.216,z+1.216,.413,.383,.432,s===1?color:coral,24);
    k.cyl(x+s*.884,.437,z+1.216,.388,.413,.057,s===1?color:coral,24);
  }
  notebook(k,x-.326,.482,z,sea);
  notebook(k,x-.296,.542,z+.021,navy);
  k.cyl(x+.45,.568,z,.073,.062,.172,milk);
  k.cyl(x+.45,.657,z,.061,.061,.014,walnut);
  pendant(k,x,z,4.8,2.37,.577,color);
}

function study(k) {
  k.room(0xe2d8c7,0xefe7da,0xfffbec);
  for(let i=-10;i<=10;i++) k.box(i*.72,4.53,0,.119,.226,14.99,maple);
  k.box(0,2.18,-7.419,15.92,4.36,.134,0x183f4e);
  // Inlaid sun, a stepped pine canopy and two bands of river colour.
  k.cyl(-4.38,2.859,-7.298,1.054,1.054,.075,brass,48).rotation.x=pi/2;
  for(let i=-36;i<=36;i++) {
    const h=1.63+.29*Math.cos(i*.274)+.373*Math.sin(i*.237);
    const fore=1.092+.292*Math.sin(i*.414);
    k.box(i*.214,h*.5,-7.219,.217,h,.048,0x478c83);
    k.box(i*.214,fore*.5,-7.156,.217,fore,.05,sea);
  }
  k.sign(1.34,2.984,-7.209,6.115,.995,label(k,'SL   /   Student Centre','SL   /   学生中心'),0x183f4e,milk);
  k.box(0,.351,-6.756,12.99,.702,.682,oak);
  k.box(0,.72,-6.756,13.094,.094,.737,maple);
  k.block(0,-6.756,13.1,.74);
  for(let i=-3;i<=3;i++) {
    const x=i*1.747;
    chair(k,x,-6.015,1,i%2?sea:navy);
    k.block(x,-6.015,.49,.59);
    if(i%2) notebook(k,x,.768,-6.72,coral);
    pendant(k,x,-6.718,4.8,2.11,.261,brass);
  }
  for(const s of sides) {
    for(let i=-11;i<=11;i++) k.box(7.862*s,2.15,i*.61,.238,4.3,.144,oak);
    for(const z of [-5.13,.27,5.83]) greenery(k,6.951*s,z,1.811);
    discussionIsland(k,s*3.697,-2.269,s===1?sea:navy);
    discussionIsland(k,s*3.697,3.107,s===1?navy:sea);
    k.sign(7.674*s,2.52,0,3.91,1.697,s===1?'UTSC   /   SL':'SCARBOROUGH',navy,milk,-s*pi/2);
  }
}

// Glassware silhouettes use separate rims, liquid levels and graduation marks.
function glassware(k,x,z,liquid) {
  const glass=0xb7e6e9;
  k.cyl(x,1.038,z,.068,.099,.124,liquid);
  k.cyl(x,1.161,z,.026,.069,.122,glass);
  k.cyl(x,1.274,z,.026,.026,.107,glass);
  k.cyl(x,1.332,z,.034,.035,.017,milk);
  k.cyl(x,1.342,z,.023,.023,.006,ink);
  k.cyl(x+.277,1.043,z,.074,.074,.136,sky);
  k.cyl(x+.277,1.157,z,.074,.074,.093,glass);
  k.cyl(x+.277,1.205,z,.081,.081,.013,milk);
  k.cyl(x+.277,1.213,z,.068,.068,.005,steel);
  for(let i=0;i<6;i++) k.box(x+.277,1.018+i*.029,z+.075,i%2?.026:.05,.005,.006,milk);
  k.cyl(x+.514,.998,z,.082,.093,.047,navy);
  k.cyl(x+.514,1.203,z,.038,.038,.372,glass);
  k.cyl(x+.514,1.101,z,.039,.039,.164,liquid);
  k.cyl(x+.514,1.396,z,.047,.047,.014,paper);
}

function labBench(k,x,z,index) {
  const teal=0x357986;
  k.shadow(x,z,5.94,2.7);
  k.block(x,z,5.3,1.42);
  k.box(x,.462,z,5.13,.924,1.28,teal);
  k.box(x,.929,z,5.33,.093,1.423,ink);
  for(const s of sides) {
    for(let i=-3;i<=3;i++) {
      const cx=x+i*.719;
      k.box(cx,.497,z+s*.645,.693,.739,.045,paper);
      k.box(cx,.781,z+s*.699,.313,.027,.067,steel);
    }
    const sx=x+s*1.2, sz=z+s*1.136;
    k.block(sx,sz,.57,.57);
    k.cyl(sx,.052,sz,.215,.279,.103,ink);
    k.cyl(sx,.381,sz,.039,.039,.595,steel);
    k.cyl(sx,.676,sz,.246,.227,.08,teal,24);
    k.box(x+s*2.16,1.279,z,.066,.61,.089,steel);
    glassware(k,x+s*1.117-.25,z+.398,[sea,coral,brass,blue][(index+s+1)%4]);
  }
  k.box(x,1.576,z,4.388,.071,.384,steel);
  k.box(x,1.121,z,3.79,.274,.167,teal);
  for(let j=-5;j<=5;j++) {
    const bx=x+.334*j, color=j%3===0?0x804829:0x92bfce;
    k.cyl(bx,1.721,z,.078,.076,.22,color);
    k.cyl(bx,1.849,z,.041,.078,.041,color);
    k.cyl(bx,1.898,z,.048,.048,.058,j%2?navy:coral);
    k.cyl(bx,1.726,z,.079,.079,.097,milk);
    k.box(bx,1.127,z+.091,.113,.108,.027,paper);
  }
  k.box(x,1.026,z+.413,.665,.101,.43,paper);
  k.box(x,1.091,z+.417,.54,.037,.331,steel);
  k.ball(x,1.227,z+.42,.136,.169,.136,sky);
  k.cyl(x,1.426,z+.42,.038,.039,.205,sky);
  k.cyl(x,1.529,z+.42,.044,.044,.017,coral);
  k.box(x+.9,.984,z-.384,.76,.021,.426,steel);
  k.box(x+.9,.999,z-.384,.692,.013,.371,dark);
  k.cyl(x+.9,1.205,z-.139,.023,.023,.448,steel);
  k.box(x+.9,1.429,z-.258,.046,.046,.281,steel);
  k.cyl(x+.9,1.391,z-.385,.023,.023,.092,steel);
}

function lab(k) {
  k.room(0xb9cacc,0xe6eded,0xf7fbfc);
  k.box(0,2.06,-8.402,15.94,4.12,.136,navy);
  k.sign(0,2.711,-8.296,5.83,1.58,label(k,'EV   /   CHEMISTRY','EV   /   化学实验室'),navy,milk);
  for(const s of sides) {
    for(let i=0;i<3;i++) labBench(k,s*3.921,-4.7+i*4.139,i+(s>0?1:0));
    const x=s*5.347;
    k.block(x,-7.762,3.899,1.155);
    k.box(x,1.403,-7.802,3.763,2.807,1.09,steel);
    k.box(x,1.714,-7.234,3.319,1.432,.081,0x406673);
    k.box(x,2.088,-7.182,3.307,.66,.033,sky);
    k.box(x,1.73,-7.141,3.373,.081,.088,milk);
    k.box(x,.956,-7.161,3.829,.088,.195,ink);
    for(let j=0;j<3;j++) k.ball(x-1.101+.243*j,.757,-7.224,.061,.061,.049,[sea,brass,coral][j]);
    for(let j=0;j<5;j++) {
      const z=-6.58+3.22*j;
      k.box(7.916*s,2.208,z,.139,3.18,3,0x538a99);
      k.box(7.797*s,3.35,z,.103,.127,2.74,milk);
      k.sign(7.815*s,2.19,z,1.94,1.681,['H','C','N','O','Na','Mg','Si','P','S','Cl'][j+(s<0?0:5)],
        j%2?navy:sea,milk,-s*pi/2);
    }
    for(const offset of [-.33,0,.33])
      k.cyl(s*3.9+offset,4.026,0,.064,.064,16.86,offset?steel:sea).rotation.x=pi/2;
  }
  // Suspended six-carbon ring with radial hydrogen atoms.
  for(let i=0;i<6;i++) {
    const a=i*pi/3, b=a+pi/6;
    k.ball(.84*Math.cos(a),2.99+.84*Math.sin(a),.31,.168,.168,.168,ink);
    k.ball(1.278*Math.cos(a),2.99+1.278*Math.sin(a),.31,.096,.096,.096,milk);
    k.box(1.057*Math.cos(a),2.99+1.057*Math.sin(a),.31,.44,.035,.035,steel).rotation.z=a;
    k.box(.728*Math.cos(b),2.99+.728*Math.sin(b),.31,.055,.84,.055,steel).rotation.z=b;
    if(i%2===0) k.box(.616*Math.cos(b),2.99+.616*Math.sin(b),.31,.043,.692,.043,steel).rotation.z=b;
  }
  for(const s of sides) k.cyl(s*.42,4.002,.31,.008,.008,.594,steel,6);
}

function buffet(k,x,title,color) {
  const z=-8.61;
  k.block(x,z,5.69,1.51);
  k.box(x,.497,z,5.57,.994,1.396,color);
  k.box(x,1.027,z,5.71,.083,1.548,milk);
  for(let i=-16;i<=16;i++) k.box(x+i*.164,.49,z+.711,.067,.92,.039,oak);
  for(const s of sides) {
    k.box(x+s*2.515,1.447,z,.066,.847,.066,brass);
    k.cyl(x+s*2.515,4.262,z,.017,.017,4.476,ink,8);
  }
  k.box(x,1.888,z,5.55,.141,.873,color);
  k.box(x,1.809,z+.327,5.34,.035,.102,milk);
  k.sign(x,2.381,z+.125,3.882,.745,title,color,milk);
  for(let j=-2;j<=2;j++) {
    const cx=x+j*.928;
    k.box(cx,1.091,z,.821,.053,.666,steel);
    k.box(cx,1.124,z,.721,.039,.55,ink);
    for(let i=0;i<12;i++)
      k.ball(cx+(i%4-1.5)*.158,1.173,z+(Math.floor(i/4)-1)*.158,.085,.071,.088,
        [0x69973c,brass,coral,0xe8c989,0xae6336][(i%2+j+3)%5]);
    k.box(cx,1.15,z+.419,.373,.023,.047,steel);
  }
}

function dining(k) {
  // A free-standing hall leaves the glazed sides open to the autumn grove.
  k.box(0,-.158,0,96,.168,84,0x849c5f);
  k.box(0,-.053,0,23,.106,24,0xe5dac8);
  k.box(0,3.256,-12,23,6.512,.176,0x2e5550);
  k.box(0,6.57,0,23,.157,24,0xfef8ee);
  k.sign(0,4.17,-11.87,12.66,1.894,label(k,'HARMONY COMMONS','Harmony Commons  餐厅'),0x2e5550,milk);
  for(let i=-4;i<=4;i++) k.box(0,6.122,i*3,22.89,.5,.183,oak);
  for(const s of sides) {
    for(let i=-4;i<=4;i++) {
      const z=i*3;
      k.box(11.38*s,3.25,z,.247,6.5,.156,ink);
    }
    for(const y of [.21,2.95,5.99]) k.box(11.38*s,y,0,.17,.131,24,ink);
    for(let i=-6;i<=6;i++) {
      const x=s*(15.322+2*Math.cos(i*2.38)), z=i*3.71;
      k.cyl(x,1.7,z,.136,.262,3.4,walnut,8);
      for(let j=0;j<5;j++)
        k.ball(x+Math.sin(j*2.36)*1.312,3.248+j*.501,z+Math.cos(j*2.36)*1.359,1.56,1.56,1.488,
          [0xc84928,0xbd8026,0xa9532a,0xe39833,0x8c9a4b][(j+i+6)%5]);
    }
    for(const z of [-6,0,6,10.62]) greenery(k,s*10.31,z,1.539);
    for(let i=0;i<4;i++) {
      const z=-4.679+4.14*i, x=s*4.586;
      k.shadow(x,z,5.634,3.212);
      k.block(x,z,4.961,2.235);
      k.box(x,.757,z,4.961,.099,1.044,maple);
      for(const a of sides) {
        k.box(x+a*1.821,.371,z,.11,.742,.862,ink);
        for(let j=-2;j<=2;j++) chair(k,x+j*.938,z+a*.836,a,[sea,coral,0x526649,brass][i]);
      }
      for(let j=-1;j<=1;j++) {
        const cx=x+j*1.59;
        k.cyl(cx,.831,z,.164,.139,.048,milk);
        k.cyl(cx+.291,.912,z,.072,.063,.217,sea);
        k.cyl(cx+.291,1.022,z,.06,.06,.013,walnut);
        pendant(k,cx,z,6.5,2.685,.361,j?0x275249:brass);
      }
      cafeTable(k,8.894*s,z,0x446c69);
    }
  }
  for(let i=-5;i<=5;i++) k.box(2.261*i,3.25,11.981,.163,6.5,.155,ink);
  for(let i=-18;i<=18;i++) k.box(i*.61,5.827,0,.098,.21,23.922,maple);
  buffet(k,-6.48,label(k,'Greens','沙拉'),0x487542);
  buffet(k,0,label(k,'Hot plates','热食'),0x9a462a);
  buffet(k,6.48,label(k,'Bakery','烘焙'),0x81613e);
}

const rooms={pool,court,atrium,library,lecture,study,lab,dining};
export function buildCampusRoom(k,id) {
  rooms[id](k);
}
