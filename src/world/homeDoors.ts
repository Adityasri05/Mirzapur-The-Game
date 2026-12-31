import {houses} from './transit';
import {RESIDENTIAL_SPECS} from '../data/worldLayout';
import {buildChunkData} from './chunkData';
import {worldToChunk} from './worldConfig';
import type {InteriorPortalDef} from '../data/interiors';

// Build door lists lazily from the same frontage orientation as the street meshes.
const cache=new Map<string,InteriorPortalDef[]>();
export function homeDoors(cx:number,cz:number){
  const key=cx+','+cz;
  let doors=cache.get(key);
  if(!doors){
    const block=buildChunkData(cx,cz);
    doors=block.structures.filter(s=>s.kind==='house'&&s.id.startsWith('chk_')).map(s=>{
      const side=s.facesNorth?-1:1;
      const pos={x:s.x,y:0,z:s.z+side*(s.depth/2+1.34)};
      return {id:'home_'+s.id,interiorId:Math.floor(s.x+s.z)%2?'courtyard_home':'indigo_home',
        districtId:block.districtId,label:'Enter house',doorPos:pos,exitPos:pos,exitYaw:side===1?Math.PI:0,doorYaw:side===1?0:Math.PI};
    });
    for(const h of RESIDENTIAL_SPECS){
      if(Math.floor(h.x/120)!==cx||Math.floor(h.z/120)!==cz)continue;
      const pos={x:h.x,y:0,z:h.z-h.depth/2-1.6};
      doors.push({id:'home_'+h.id,interiorId:h.id==='house_sw1'?'player_home':h.seed%2?'indigo_home':'courtyard_home',
        districtId:block.districtId,label:h.id==='house_sw1'?'Enter your home':'Enter house',doorPos:pos,exitPos:pos,exitYaw:0,doorYaw:Math.PI});
    }
    cache.set(key,doors);
  }
  return doors;
}
export function nearbyHome(x:number,z:number):InteriorPortalDef|undefined{
  if(Math.abs(x)>610||Math.abs(z)>610)return houses.find(h=>Math.abs(h.doorPos.x-x)<2.1&&Math.abs(h.doorPos.z-z)<2.1);
  const {cx,cz}=worldToChunk(x,z);
  let best:InteriorPortalDef|undefined,dist=2.15;
  for(let i=Math.max(-5,cx-1);i<=Math.min(4,cx+1);i++)
    for(let j=Math.max(-5,cz-1);j<=Math.min(4,cz+1);j++)
      for(const door of homeDoors(i,j)){
        const d=Math.hypot(x-door.doorPos.x,z-door.doorPos.z);
        if(d<dist){best=door;dist=d;}
      }
  return best;
}
