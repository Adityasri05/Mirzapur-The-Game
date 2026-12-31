import { OPEN_WORLD_NPCS } from './src/data/npcPopulation';
import { liveWorld } from './src/systems/liveWorld';
import { createInitialFleetMap } from './src/data/vehicles';
import { parkedVehicleAt } from './src/systems/npcAi';
import assert from 'node:assert/strict';
import { TrafficSimulationEngine } from './src/systems/trafficAi';
import { INITIAL_PLAYER_SPAWN } from './src/data/worldLayout';
import { VEHICLE_SPECS } from './src/data/vehicles';

const traffic = new TrafficSimulationEngine();
const {x,z} = INITIAL_PLAYER_SPAWN.pos;
function advance(seconds:number) {
  for(let i=0;i<seconds*30;i++) traffic.step(1/30,x,z);
}
advance(16);
const queue=traffic.pool.filter(a=>a.active && a.z===-2.15 && a.x<12 && a.x>-20 && a.speed===0)
  .sort((a,b)=>b.x-a.x);
assert(queue.length>=2);
const lead=queue[0];
assert.equal(lead.stoppedReason,'signal');
assert(Math.abs(lead.x+VEHICLE_SPECS[lead.category].length/2-(18-6.45-.35))<.03);
assert(!queue.some(a=>a.category==='sedan'));
const follower=queue[1];
assert(follower);
const driver=follower.driver;
advance(10);
assert(follower.active && follower.x>18 && follower.speed>0);
assert.equal(follower.driver,driver);
console.log('Chowk queue waited behind the line and cleared on green');

liveWorld.vehicles=createInitialFleetMap();
assert.equal(parkedVehicleAt(-24,7.46)?.id,'veh_chowk_sedan_1');
for (const n of OPEN_WORLD_NPCS) assert(!parkedVehicleAt(n.position.x,n.position.z),n.id+' starts in a parked vehicle');
console.log('Checked pedestrian spawns against the initial fleet');

const rider=traffic.pool.find(a=>a.active&&a.driver&&(a.category==='motorcycle'||a.category==='scooter'));
assert(rider);
const person=rider.driver;
traffic.knockOffRider(rider.id,1);
assert(!rider.riderFall);
traffic.knockOffRider(rider.id,7);
assert.equal(rider.speed,0);
const before=rider.posCoord;
advance(1);
assert(rider.riderFall&&rider.posCoord===before);
advance(2);
assert(!rider.riderFall&&rider.driver===person);
console.log('Rider knockdown, stop and remount passed');

import {selectWalls,obscured} from './src/world/occlusion';
import {Box3,Vector3} from 'three';
const porchEye=new Vector3(-24,2,11);
const blocked=new Box3(new Vector3(-26,0,32),new Vector3(-22,4,36));
selectWalls(porchEye);
assert(obscured(porchEye,blocked));
assert(!obscured(porchEye,new Box3(new Vector3(-26,0,15),new Vector3(-22,4,20))));
assert(!obscured(porchEye,new Box3(new Vector3(-26,0,32),new Vector3(-22,40,36))));
assert(!obscured(porchEye,new Box3(new Vector3(-44,0,32),new Vector3(-22,4,36))));
console.log('Porch wall culls only fully obscured bounds');
