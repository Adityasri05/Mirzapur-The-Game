import {onTransportGround} from '../../world/transit';
import {useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';
import {liveWorld} from '../../systems/liveWorld';
import {isPointOnRoad,isPointInWater} from '../../world/roadNetwork';
import {ridgeHeight,seeded,type forest,ghatX} from '../../world/outerWorld';

// A tuft or leafy spray is a single mesh with vertex-shaded tips.
function spray(grass:boolean){
  const rng=seeded(grass?134:597),vertices:number[]=[],colors:number[]=[];
  for(let i=0;i<(grass?17:44);i++){
    const angle=rng()*6.283,s=Math.sin(angle),c=Math.cos(angle);
    const r=grass?rng()*.33:.59+rng()*.31;
    const x=s*r,z=c*r,y=grass?0:rng()*1.44-.72;
    const w=grass?.012+rng()*.015:.115,h=grass?.34+rng()*.66:.18+rng()*.27;
    const dx=s*h*(grass?.4:.81),dz=c*h*(grass?.4:.81);
    vertices.push(x-w*c,y,z+w*s,x+w*c,y,z-w*s,x+dx,y+h,z+dz);
    const b=.75+rng()*.48;
    colors.push(.44,.47,.36,.65,.69,.54,b*1.32,b*1.24,b*.76);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}
const blades=spray(true),sprigs=spray(false);
export const grassMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
const wind={value:0};
grassMaterial.onBeforeCompile=shader=>{
  shader.uniforms.windTime=wind;
  shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      vec3 origin=instanceMatrix[3].xyz;
      float gust=sin(windTime*1.7+dot(origin.xz,vec2(.19,.13)));
      transformed.x+=max(0.,position.y)*gust*(origin.y>1.?.027:.13);
    #endif
  `);
};
export function Undergrowth({sectors}:{sectors:ReturnType<typeof forest>}){
  const grass=useRef<THREE.InstancedMesh>(null),leaves=useRef<THREE.InstancedMesh>(null);
  const patches=useMemo(()=>{
    const cells=new Map<number,(typeof sectors)[number]['leaves']>();
    for(const sector of sectors)for(const row of sector.leaves){
      const key=Math.floor(row[0]/70)*100+Math.floor(row[2]/70);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key)!.push(row);
    }
    return cells;
  },[sectors]);
  const tile=useRef(''),obj=useMemo(()=>new THREE.Object3D(),[]),color=useMemo(()=>new THREE.Color(),[]);
  useFrame(({clock})=>{
    wind.value=clock.elapsedTime;
    const p=liveWorld.playerPos,cx=Math.floor(p.x/10),cz=Math.floor(p.z/10);
    const key=cx+','+cz;
    if(tile.current===key)return;
    tile.current=key;
    const g=grass.current!,l=leaves.current!;
    g.count=l.count=0;
    function place(mesh:THREE.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,a:number,c:string){
      if(mesh.count>=mesh.instanceMatrix.count)return;
      obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.y=a;obj.updateMatrix();
      mesh.setMatrixAt(mesh.count,obj.matrix);mesh.setColorAt(mesh.count++,color.set(c));
    }
    if(Math.hypot(p.x,p.z)>740){
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)
      for(const row of patches.get((Math.floor(p.x/70)+dx)*100+Math.floor(p.z/70)+dz)??[]){
        const [x,y,z,w,h,d,c,a]=row;
        if(Math.abs(x-p.x)<68&&Math.abs(z-p.z)<68)place(l,x,y,z,w,h,d,a??0,c);
      }
      for(let i=cx-3;i<=cx+3;i++)for(let j=cz-3;j<=cz+3;j++){
        const rng=seeded(1337+(i+145)*763+(j+150)*3178);
        for(let n=0;n<36;n++){
          const x=(i+rng())*10,z=(j+rng())*10,h=.13+rng()*.39;
          if(Math.abs(x-ghatX)<106&&z< -465&&z> -530||isPointInWater(x,z,.4)||onTransportGround(x,z)||isPointOnRoad(x,z,1))continue;
          place(g,x,ridgeHeight(x,z)-.03,z,.82,h,.82,x+z,n%3?'#688944':'#8a893f');
        }
      }
    }
    for(const mesh of [g,l]){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  });
  return <>
    <instancedMesh ref={grass} args={[blades,grassMaterial,1800]} count={0}/>
    <instancedMesh ref={leaves} args={[sprigs,grassMaterial,512]} count={0}/>
  </>;
}
