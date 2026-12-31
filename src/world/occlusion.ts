import {streetSource,StreetBatches} from '../engine/streetBatches';
import * as THREE from 'three';
import {RESIDENTIAL_SPECS,SHOP_SPECS} from '../data/worldLayout';
import type {Vec3} from '../types/game';

// Test the projection of an entire padded block against a solid house wall.
// Ratios vary monotonically across the block, so the two depth extremes
// bound every projected corner. Only use outside the detailed shadow ring.
export function behindHouse(eye:Vec3,x:number,z:number,half:number){
  const dz=z-eye.z;
  if(Math.abs(dz)<=half+32)return false;
  const side=Math.sign(dz),dx=x-eye.x;
  for(const house of RESIDENTIAL_SPECS){
    if(house.rotationY!==0||Math.abs(house.x-eye.x)>30)continue;
    const distance=(house.z-eye.z)*side-house.depth/2;
    if(distance<=.15||distance>30)continue;
    const near=distance/(Math.abs(dz)-half),far=distance/(Math.abs(dz)+half);
    if(eye.y+(-4-eye.y)*near<.15||eye.y+(42-eye.y)*near>house.height-.15)continue;
    const margin=house.width/2-.18;
    if(Math.abs(eye.x+dx*near-house.x)+half*near<margin&&
       Math.abs(eye.x+dx*far-house.x)+half*far<margin)return true;
  }
  return false;
}


// Use only the opaque rear volume of the recessed market shops. Test both
// depth extremes of a world box against a single wall to avoid hiding corners.
const walls=[...RESIDENTIAL_SPECS,...SHOP_SPECS.map(s=>({...s,depth:s.depth-2}))];
const nearby:typeof walls=[];
export function selectWalls(eye:Vec3){
  nearby.length=0;
  for(const wall of walls)if(Math.abs(wall.z-eye.z)<40&&Math.abs(wall.x-eye.x)<36)nearby.push(wall);
}
export function obscured(eye:Vec3,{min,max}:THREE.Box3){
  const side=min.z>eye.z?1:max.z<eye.z?-1:0;
  if(!side)return false;
  const front=side===1?min.z-eye.z:eye.z-max.z;
  const back=side===1?max.z-eye.z:eye.z-min.z;
  for(const w of nearby){
    const depth=(w.z-eye.z)*side-w.depth/2+.15;
    if(depth<=.2||depth>=front)continue;
    const a=depth/front,b=depth/back;
    const left=w.x-w.width/2+.12-eye.x,right=w.x+w.width/2-.12-eye.x;
    const x0=min.x-eye.x,x1=max.x-eye.x;
    if(Math.min(x0*a,x0*b)<left||Math.max(x1*a,x1*b)>right)continue;
    const y0=min.y-eye.y,y1=max.y-eye.y;
    if(eye.y+Math.min(y0*a,y0*b)>.08&&eye.y+Math.max(y1*a,y1*b)<w.height-.15)return true;
  }
  return false;
}

type TileItem={mesh:THREE.Mesh;box:THREE.Box3;source?:ReturnType<typeof streetSource>;shown?:boolean};
const tiles=new WeakMap<THREE.Group,{
  items:TileItem[];
  previous:THREE.Plane[];
  eye:THREE.Vector3;
  shadows:boolean;
}>();
export function indexTile(group:THREE.Group){
  const list:TileItem[]=[];
  const shown=group.visible;
  group.visible=true;
  group.traverseVisible(mesh=>{
    if(!(mesh instanceof THREE.Mesh)||mesh.children.length||mesh.userData.animated||mesh instanceof THREE.SkinnedMesh)return;
    if(mesh instanceof THREE.InstancedMesh){
      mesh.computeBoundingBox();
      if(mesh.boundingBox)list.push({mesh,box:mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(1)});
    }else{
      const g=mesh.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      if(g.boundingBox)list.push({mesh,box:g.boundingBox.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(.25)});
    }
  });
  for(const item of list){
    item.source=streetSource(item.mesh);
    if(item.source)item.mesh.visible=false;
  }
  group.visible=shown;
  tiles.set(group,{items:list,previous:[],eye:new THREE.Vector3(),shadows:false});
  return ()=>{
    for(const item of list)item.mesh.visible=true;
    tiles.delete(group);
  };
}
export function cullTile(group:THREE.Group,eye:Vec3,view:THREE.Frustum,shadows:boolean,batches:StreetBatches){
  const tile=tiles.get(group);
  if(!tile)return;
  if(tile.previous.length&&tile.shadows===shadows&&tile.eye.equals(eye as THREE.Vector3)&&
    tile.previous.every((plane,i)=>plane.equals(view.planes[i]))){
    for(const item of tile.items)if(item.shown&&item.source)batches.submit(item.source);
    return;
  }
  if(!tile.previous.length)tile.previous=view.planes.map(p=>p.clone());
  else tile.previous.forEach((plane,i)=>plane.copy(view.planes[i]));
  tile.eye.set(eye.x,eye.y,eye.z);
  tile.shadows=shadows;
  for(const item of tile.items){
    const {mesh,box,source}=item;
    item.shown=(shadows&&mesh.castShadow)||(view.intersectsBox(box)&&!obscured(eye,box));
    if(!source)mesh.visible=item.shown;
    else if(item.shown)batches.submit(source);
  }
}
