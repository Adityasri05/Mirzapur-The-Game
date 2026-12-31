import {RESIDENTIAL_SPECS} from '../data/worldLayout';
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
