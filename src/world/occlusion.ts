import {airports,airportPoint,houses,point} from './transit';
import {batchScenery,visitRigid} from '../engine/batchScenery';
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
// Regional homes have an opaque 13 x 5 x 12 shell. Work in a
// forward/lateral basis so every quarter-turn uses the same projection.
const rows=Array.from({length:4},(_,i)=>houses.filter(h=>h.i===i).map(h=>point(i,h.x,h.z)));
let row=-1;
const terminals=airports.map(i=>({...airportPoint(i,0,46),axis:1}));
let terminal:typeof terminals[number]|undefined;
// In terminal coordinates an axis-aligned world box has equal projected
// half-width and depth. Only reject it if one opaque panel covers all corners.
function behindTerminal(eye:Vec3,min:THREE.Vector3,max:THREE.Vector3,hall:typeof terminals[number]){
  const sx=eye.x-hall.x,sz=eye.z-hall.z;
  const x=-sz,z=sx;
  const dx=(min.x+max.x)*.5-eye.x,dz=(min.z+max.z)*.5-eye.z;
  const u=-dz,v=dx;
  const half=Math.max(max.x-min.x,max.z-min.z)*.5;
  for(let side=0;side<4;side++){
    const ends=side<2,forward=ends?v:u,lateral=ends?u:v;
    const offset=ends?x:z;
    const depth=(side%2?1:-1)*(ends?9.4:15.9)-(ends?z:x);
    if(Math.abs(depth)<.2||Math.abs(forward)<=Math.abs(depth)+half||forward*depth<=0)continue;
    const a=Math.abs(depth)/(Math.abs(forward)-half),b=Math.abs(depth)/(Math.abs(forward)+half);
    if(eye.y+(min.y-eye.y)*a<.06||eye.y+(max.y-eye.y)*a>5.4)continue;
    const lo=offset+Math.min((lateral-half)*a,(lateral-half)*b);
    const hi=offset+Math.max((lateral+half)*a,(lateral+half)*b);
    if(ends?lo>-15.9&&hi<15.9&&(lo>3.1||hi< -3.1):lo> -9.3&&hi<9.3)return true;
  }
  return false;
}
export function selectWalls(eye:Vec3){
  row=-1;
  terminal=undefined;
  if(eye.y>.1&&eye.y<5.4)for(const hall of terminals)if((eye.x-hall.x)**2+(eye.z-hall.z)**2<60**2)terminal=hall;
  if(eye.y<7&&Math.max(Math.abs(eye.x),Math.abs(eye.z))>700){
    const i=Math.round(Math.atan2(eye.x,eye.z)*2/Math.PI+4)%4;
    const center=point(i);
    if(Math.hypot(center.x-eye.x,center.z-eye.z)<245)row=i;
  }
  nearby.length=0;
  for(const wall of walls)if(Math.abs(wall.z-eye.z)<40&&Math.abs(wall.x-eye.x)<36)nearby.push(wall);
}
export function obscured(eye:Vec3,{min,max}:THREE.Box3){
  if(terminal)return behindTerminal(eye,min,max,terminal);
  if(row>=0){
    const swap=row%2===1;
    const lateral=swap?eye.z:eye.x,origin=swap?eye.x:eye.z;
    const lo=swap?min.x:min.z,hi=swap?max.x:max.z;
    const direction=lo>origin?1:hi<origin?-1:0;
    if(!direction)return false;
    const near=direction>0?lo-origin:origin-hi;
    const far=direction>0?hi-origin:origin-lo;
    const depth=((swap?rows[row][0].x:rows[row][0].z)-origin)*direction-5.9;
    if(depth<=.2||depth>=near)return false;
    const a=depth/near,b=depth/far;
    const dy=min.y-eye.y,ty=max.y-eye.y;
    if(eye.y+Math.min(dy*a,dy*b)<.06||eye.y+Math.max(ty*a,ty*b)>4.94)return false;
    const left=(swap?min.z:min.x)-lateral,right=(swap?max.z:max.x)-lateral;
    const l=lateral+Math.min(left*a,left*b),r=lateral+Math.max(right*a,right*b);
    if(r-l>=12.8)return false;
    return rows[row].some(p=>l>(swap?p.z:p.x)-6.4&&r<(swap?p.z:p.x)+6.4);
  }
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

// The directional shadow camera is much smaller than the play area.
// Use its actual clipping planes even for batches spanning multiple districts.
let shadowView:THREE.Frustum|undefined;
export function mayCastShadow(box:THREE.Box3){return !shadowView||shadowView.intersectsBox(box)}
export function setShadowView(view?:THREE.Frustum){shadowView=view}

type TileItem={mesh:THREE.Mesh;box:THREE.Box3;source?:ReturnType<typeof streetSource>;shown?:boolean};
const tiles=new WeakMap<THREE.Group,{
  shadowBounds:THREE.Box3;
  items:TileItem[];
  previous:THREE.Plane[];
  eye:THREE.Vector3;
  shadows:boolean;
}>();
export function indexTile(group:THREE.Group){
  const list:TileItem[]=[];
  const shown=group.visible;
  group.visible=true;
  visitRigid(group,mesh=>{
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
  const shadowBounds=new THREE.Box3();
  for(const item of list){
    if(item.mesh.castShadow)shadowBounds.union(item.box);
    item.source=streetSource(item.mesh);
    if(item.source)item.mesh.visible=false;
  }
  // These leaves are submitted by StreetBatches. Skip entire branches
  // only when every descendant is accounted for, including hidden ones.
  const submitted=new Set<THREE.Object3D>();
  const pruned:THREE.Group[]=[];
  for(const item of list)if(item.source)submitted.add(item.mesh);
  function prune(parent:THREE.Object3D){
    for(const child of parent.children){
      if(!(child instanceof THREE.Group)||!child.visible||child.userData.animated||!child.children.length)continue;
      prune(child);
      if(child.children.every(node=>submitted.has(node))){
        child.visible=false;
        submitted.add(child);
        pruned.push(child);
      }
    }
  }
  prune(group);
  group.visible=shown;
  tiles.set(group,{shadowBounds,items:list,previous:[],eye:new THREE.Vector3(),shadows:false});
  return ()=>{
    for(const item of list)item.mesh.visible=true;
    for(const branch of pruned)branch.visible=true;
    tiles.delete(group);
  };
}
export function cullTile(group:THREE.Group,eye:Vec3,view:THREE.Frustum,shadows:boolean,batches:StreetBatches){
  const tile=tiles.get(group);
  if(!tile)return;
  // Moving sunlight cannot affect a tile outside the shadow camera.
  if(shadows&&shadowView)shadows=!tile.shadowBounds.isEmpty()&&shadowView.intersectsBox(tile.shadowBounds);
  if(!(shadows&&shadowView)&&tile.previous.length&&tile.shadows===shadows&&tile.eye.equals(eye as THREE.Vector3)&&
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
    item.shown=(shadows&&mesh.castShadow&&(!shadowView||shadowView.intersectsBox(box)))||(view.intersectsBox(box)&&!obscured(eye,box));
    if(!source)mesh.visible=item.shown;
    else if(item.shown)batches.submit(source);
  }
}

// Town groups remain in their local React trees for animation and lighting.
// Submit rigid meshes through the same world-space buffer as streamed streets.
const townRoots=new Set<THREE.Group>();
export function batchTown(group:THREE.Group,size=30){
  const restore=batchScenery(group,size,true);
  group.updateWorldMatrix(true,true);
  const clear=indexTile(group);
  townRoots.add(group);
  return ()=>{townRoots.delete(group);clear();restore()};
}
export function submitTown(eye:THREE.Vector3,view:THREE.Frustum,shadows:boolean,batches:StreetBatches){
  for(const root of townRoots)cullTile(root,eye,view,shadows,batches);
}
