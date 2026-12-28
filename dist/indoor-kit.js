import * as THREE from 'three';

// One short-lived set of geometries per visit. Only batch our own static
// primitives. Text, floor maps and custom shop displays keep their materials.
export function modelingKit(group,lang,size=[]) {
  const geometry = new Map(), materials = new Map(), batches = new Map(), blocks = [];
  const get = (map,key,create) => {
    if (!map.has(key)) map.set(key,create());
    return map.get(key);
  };
  const unit = () => get(geometry,'box',()=>new THREE.BoxGeometry());
  const plane = () => get(geometry,'plane',()=>new THREE.PlaneGeometry());
  let shell = false;
  function primitive(geo,x,y,z,w,h,d,color,angle=0) {
    const mat=get(materials,color,()=>new THREE.MeshStandardMaterial({color,roughness:.8}));
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.rotation.y=angle;
    mesh.castShadow=!shell;
    mesh.receiveShadow=true;
    get(batches,geo.id+'-'+shell,()=>[]).push(mesh);
    group.add(mesh);
    return mesh;
  }
  function box(x,y,z,w,h,d,color,rotY=0) {
    return primitive(unit(),x,y,z,w,h,d,color,rotY);
  }
  function cyl(x,y,z,top,bottom,h,color,segments=16) {
    const r=Math.max(top,bottom);
    const geo=get(geometry,[top/r,bottom/r,segments].join('/'),()=>new THREE.CylinderGeometry(top/r,bottom/r,1,segments));
    return primitive(geo,x,y,z,r,h,r,color);
  }
  function ball(x,y,z,w,h,d,color) {
    const geo=get(geometry,'sphere',()=>new THREE.SphereGeometry(1,12,8));
    return primitive(geo,x,y,z,w,h,d,color);
  }
  function block(x,z,w,d) { blocks.push([x-w/2,z-d/2,x+w/2,z+d/2]); }
  function panel(x,y,z,w,h,mat,rotY=0) {
    const mesh=new THREE.Mesh(plane(),mat);
    mesh.position.set(x,y,z);
    mesh.rotation.y=rotY;
    mesh.scale.set(w,h,1);
    group.add(mesh);
    return mesh;
  }
  function canvasTexture(width,height,draw) {
    const canvas=document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    draw(canvas.getContext('2d'),width,height);
    const tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=4;
    return tex;
  }
  function sign(x,y,z,w,h,text,bg,fg,rotY=0) {
    const key=JSON.stringify([w,h,text,bg,fg]);
    const mat=get(materials,key,()=>{
      const scale=Math.min(1024/w,768/h,Math.max(192,160/h));
      const map=canvasTexture(Math.ceil(w*scale),Math.ceil(h*scale),(c,W,H)=>{
        c.fillStyle=new THREE.Color(bg).getStyle();
        c.fillRect(0,0,W,H);
        c.fillStyle=new THREE.Color(fg).getStyle();
        c.textAlign='center'; c.textBaseline='middle';
        const lines=String(text).split('\n');
        const font='px "Segoe UI", "Microsoft YaHei", sans-serif';
        c.font='800 100'+font;
        const px=Math.min(H/(lines.length+.45),W*91/Math.max(...lines.map(t=>c.measureText(t).width),1));
        c.font='800 '+px+font;
        lines.forEach((line,i)=>c.fillText(line,W/2,H*.49+(i-(lines.length-1)/2)*px*1.12));
      });
      return new THREE.MeshBasicMaterial({map,toneMapped:false});
    });
    return panel(x,y,z,w,h,mat,rotY);
  }
  function shadow(x,z,w,d) {
    const mat=get(materials,'shadow',()=>{
      const map=canvasTexture(64,64,c=>{
        const g=c.createRadialGradient(32,32,0,32,32,32);
        g.addColorStop(0,'#23171685'); g.addColorStop(.58,'#2616104a'); g.addColorStop(1,'#26161000');
        c.fillStyle=g; c.fillRect(0,0,64,64);
      });
      return new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    });
    const mesh=panel(x,.008,z,w,d,mat);
    mesh.rotation.x=-Math.PI/2;
    return mesh;
  }
  function plant(x,z,s=1) {
    shadow(x,z,1.05*s,.88*s);
    cyl(x,.22*s,z,.24*s,.18*s,.44*s,'#e8d4ba');
    cyl(x,.44*s,z,.21*s,.2*s,.01*s,'#573b28');
    for (let i=0;i<13;i++) {
      const a=i*2.4, r=(.08+.08*(i%3))*s, h=(1.26-.016*i-.12*(i%3))*s;
      const leaf=ball(x+r*Math.sin(a),h*.85,z+r*Math.cos(a),.082*s,.36*s,.05*s,['#34633f','#6a9044','#3c795a'][i%3]);
      leaf.rotation.set(.23+.22*(i%3),a,0,'YXZ');
      cyl(x+r*.42*Math.sin(a),(.37*s+h*.76)/2,z+r*.42*Math.cos(a),.011*s,.014*s,h*.76-.37*s,'#416440',6)
        .rotation.set(.15+.12*(i%3),a,0,'YXZ');
    }
  }

  function room(floor,wall,ceiling) {
    const [w,d,h]=size, X=w/2,Z=d/2;
    shell=true;
    const tile=canvasTexture(512,512,(c,W,H)=>{
      c.fillStyle=new THREE.Color(floor).getStyle(); c.fillRect(0,0,W,H);
      c.fillStyle='#37230f12'; c.fillRect(0,0,2,H); c.fillRect(0,0,W,2);
      c.fillStyle='#ffffff2a'; c.fillRect(2,2,2,H); c.fillRect(2,2,W,2);
      for (let i=0;i<1700;i++) {
        c.fillStyle=i%2?'#ffffff0d':'#2e150809';
        c.fillRect((i*97)%512,((i*i*13+3*i)%509),3,1.5);
      }
    });
    tile.wrapS=tile.wrapT=THREE.RepeatWrapping;
    tile.repeat.set(w/1.15,d/1.15);
    const surface=panel(0,0,0,w,d,new THREE.MeshStandardMaterial({map:tile,roughness:.55}));
    surface.rotation.x=-Math.PI/2;
    surface.receiveShadow=true;
    box(0,h+.08,0,w+.3,.16,d+.3,ceiling);
    box(0,h/2,-Z-.08,w,h,.16,wall);
    const base=new THREE.Color(wall).multiplyScalar(.46);
    for (const side of [-1,1]) {
      box(side*(X+.08),h/2,0,.16,h,d,wall);
      box(side*(X-.015),.073,0,.03,.146,d,base);
    }
    box(0,.073,-Z+.015,w,.146,.03,base);
    // Glazed entry. Real depth outside the windows prevents a flat backdrop
    // when looking back from the counter.
    const top=Math.min(h-.32,4.6);
    box(0,(h+top)/2,Z+.06,w,h-top,.12,wall);
    const frame='#354451';
    const n=Math.ceil(X/1.9);
    for (let i=-n;i<=n;i++) if (i!==0)
      box(i*X/n,top/2,Z,.1,top,.14,frame);
    for (const y of [.05,top-.05,2.43]) box(0,y,Z,w,.085,.14,frame);
    for (const side of [-1,1]) {
      box(side*.045,1.21,Z,.08,2.42,.1,frame);
      box(side*.18,1.15,Z-.1,.036,.53,.06,'#a1a7a7');
    }
    box(0,-.16,Z+22,w+140,.26,44,'#b8b5a9');
    box(0,-.045,Z+7,w+100,.05,7,'#777f84');
    for (let j=-7;j<=7;j++) {
      const x=j*6, bh=5+Math.cos(j*2)*2;
      box(x,bh/2,Z+22,6,bh,8,['#b66f5b','#b59978','#bbbfb4'][Math.abs(j)%3]);
      box(x,1.5,Z+17.96,5.4,2.4,.2,'#476171');
      if (!(j%2)) {
        cyl(x,1.7,Z+12,.12,.2,3.4,'#68533f',7);
        for(let i=0;i<5;i++) ball(x+Math.cos(i*4)*1.04,3.8+i*.35,Z+12+Math.sin(i*4),1.7,1.65,1.6,
          ['#7e933b','#aabc58','#538050','#d5913d','#ad6e39'][Math.abs(j+i)%5]);
      }
    }
    const rows=Math.max(2,Math.round(w/4.6)), spacing=w/rows;
    for (let i=0;i<rows;i++) {
      const x=(i-(rows-1)/2)*spacing;
      box(x,h-.035,0,.22,.06,d*.92,'#98a1aa');
      const tube=box(x,h-.07,0,.15,.03,d*.91,'#fffceb');
      tube.material.emissive.set('#fff8dd');
    }
    shell=false;
  }
  function batch() {
    for(const list of batches.values()) {
      if (list.length<2) continue;
      const mat=new THREE.MeshStandardMaterial({roughness:.78});
      const merged=new THREE.InstancedMesh(list[0].geometry,mat,list.length);
      merged.receiveShadow=true;
      merged.castShadow=list[0].castShadow;
      list.forEach((mesh,i)=>{
        mesh.updateMatrix();
        merged.setMatrixAt(i,mesh.matrix);
        merged.setColorAt(i,mesh.material.color.clone().add(mesh.material.emissive));
        group.remove(mesh);
      });
      group.add(merged);
    }
    batches.clear();
  }
  return {group,lang,box,cyl,ball,sign,plant,shadow,block,blocks,room,batch};
}

export function disposeVisit(scene) {
  const resources=new Set();
  scene.traverse(o=>{
    if(o.isInstancedMesh || o.isLight) resources.add(o);
    if(o.geometry) resources.add(o.geometry);
    if(o.material) for(const mat of [o.material].flat()) {
      resources.add(mat);
      for(const value of Object.values(mat)) if(value?.isTexture) resources.add(value);
    }
  });
  resources.forEach(r=>r.dispose?.());
  scene.clear();
}
