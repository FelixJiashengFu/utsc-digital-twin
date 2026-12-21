import * as THREE from 'three';

// The third-person camera can pass through the crown of a maple or behind a
// street sign. Hide just that instance, leaving the rest of the batch in place.
export function streetView(group) {
  const dims={Maple:[1.9,5.8],Lamp:[.42,4.5],Welcome:[2.2,2.5],Bench:[1,.98],Cycle:[1.1,1.35],Planter:[1,1.1]};
  for(const {name,r,h} of group.userData.occluders||[]) dims[name]=[r,h];
  const instances=[];
  const zero=new THREE.Matrix4().makeScale(0,0,0);
  group.updateMatrixWorld(true);
  group.traverse(mesh=>{
    if (!mesh.isInstancedMesh || !dims[mesh.name]) return;
    const [radius,height]=dims[mesh.name];
    for (let i=0;i<mesh.count;i++) {
      const base=new THREE.Matrix4();
      mesh.getMatrixAt(i,base);
      const pos=new THREE.Vector3().setFromMatrixPosition(base).applyMatrix4(mesh.matrixWorld);
      instances.push({mesh,i,base,pos,radius,height,hidden:false});
    }
  });
  return function update(eye,focus,active) {
    const dx=eye.x-focus.x, dz=eye.z-focus.z;
    const length=Math.max(.001,dx*dx+dz*dz);
    for (const entry of instances) {
      const {mesh,i,base,pos,radius,height}=entry;
      const u=pos.x-focus.x,v=pos.z-focus.z;
      const t=THREE.MathUtils.clamp((u*dx+v*dz)/length,0,1);
      const y=focus.y+(eye.y-focus.y)*t;
      const blocked=active && t>.025 && y<pos.y+height+.45 && y>pos.y-.25 &&
        (u-t*dx)**2+(v-t*dz)**2 < (radius+(entry.hidden ? .9 : .65))**2;
      if (blocked!==entry.hidden) {
        entry.hidden=blocked;
        mesh.setMatrixAt(i,blocked?zero:base);
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  };
}
