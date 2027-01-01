import * as THREE from 'three';
import {WORLD_CONFIG} from './worldConfig';

export const edge = WORLD_CONFIG.playableHalf;
export const ghatX=665;
export function reserve(x:number,z:number){
  const r=Math.hypot(x,z);
  return r>=1140 && r<1540 && Math.abs(z+556)>42 && !(Math.abs(x-ghatX)<132 && z< -430 && z> -600);
}
export function seeded(seed:number){
  return ()=> (seed=seed*16807%2147483647)/2147483647;
}
export function ridgeHeight(x:number,z:number){
  const r=Math.hypot(x,z);
  const slope=THREE.MathUtils.smoothstep(r,1580,1880);
  const gorge=THREE.MathUtils.smoothstep(Math.abs(z+556),49,118);
  const a=Math.atan2(x,z);
  return slope*gorge*(144+40*Math.sin(a*19)+22*Math.cos(a*33)+14*Math.sin(x*.062+z*.041)+7*Math.sin(z*.19-x*.13));
}

export function hills(){
  const mesh=new THREE.RingGeometry(1560,2020,384,38);
  mesh.rotateX(-Math.PI/2);
  const p=mesh.attributes.position;
  const colors=[];
  const random=seeded(831);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=ridgeHeight(x,z);
    p.setY(i,h-.09);
    const color=new THREE.Color('#486832').lerp(new THREE.Color('#968373'),THREE.MathUtils.smoothstep(h,28,169));
    colors.push(...color.multiplyScalar(.76+random()*.35).toArray());
  }
  mesh.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  mesh.computeVertexNormals();
  return mesh;
}

export type Stamp = [number,number,number,number,number,number,string,number?];
export function forest(){
  const random=seeded(578);
  const sectors=Array.from({length:32},()=>({trunks:[] as Stamp[],leaves:[] as Stamp[],shade:[] as Stamp[],understory:[] as Stamp[]}));
  for(let i=0;i<16800;i++){
    const a=random()*Math.PI*2,r=1120+random()*493;
    const x=r*Math.sin(a), z=r*Math.cos(a);
    if(Math.abs(z+556)<36 || (Math.abs(x-ghatX)<135 && z< -426 && z> -600))continue;
    if(Math.abs(z)<5 || Math.abs(x)<5)continue;
    const y=ridgeHeight(x,z),h=4+random()*9,b=h*(.18+random()*.18);
    const tile=sectors[Math.floor(a*16/Math.PI)];
    const tint=['#385a25','#486d32','#284c29','#688534','#304f1f'][i%5];
    tile.trunks.push([x,y+h*.29-.25,z,.17+h*.009,h*.65,.17+h*.009,'#55402b']);
    tile.leaves.push([x,y+h*.73,z,b,h*.34,b*.85,tint,a]);
    if(r<1510){
      tile.leaves.push([x+b*.66,y+h*.62,z-b*.3,b*.74,h*.22,b*.68,tint,a]);
      if(i%2===0)tile.understory.push([x+1.4,y+.32,z+.8,1.27,.64,.88,i%4?'#748334':'#566a26',a]);
      tile.shade.push([x,.008,z,b*1.25,.02,b*1.08,'#293c20',a]);
    }
  }
  return sectors;
}
