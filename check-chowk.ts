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

import {StreetBatches,streetSource} from './src/engine/streetBatches';
import {indexTile,cullTile} from './src/world/occlusion';
import {Group,Mesh,MeshStandardMaterial,BoxGeometry,InstancedMesh,Matrix4,Frustum,Color} from 'three';

// Two separate chunks, one draw. Check exact transforms after moving the
// camera across a tile boundary, including unchanged-frame buffer reuse.
{
  const batches=new StreetBatches();
  const mat=new MeshStandardMaterial();
  const geo=new BoxGeometry();
  const eye=new Vector3(100,2,0);
  selectWalls(eye);
  const view=new Frustum().setFromProjectionMatrix(new Matrix4().makeOrthographic(-20,20,8,-8,.1,100));
  const objects=[-6,7].map(x=>{
    const group=new Group();
    const mesh=new Mesh(geo,mat);
    mesh.position.set(x,0,-20);
    mesh.rotation.y=.42;
    mesh.scale.set(2,3,1);
    group.add(mesh);group.updateMatrixWorld(true);
    return {mesh,group,cleanup:indexTile(group)};
  });
  const update=(start:number)=>{
    for(const {group} of objects.slice(start))cullTile(group,eye,view,false,batches);
    batches.flush();
  };
  update(0);
  assert.equal(batches.children.length,1);
  const draw=batches.children[0] as InstancedMesh;
  assert.equal(draw.count,2);
  assert.equal(draw.material,mat);
  const initialRadius=draw.boundingSphere!.radius;
  const bufferVersion=draw.instanceMatrix.version;
  update(0);assert.equal(draw.instanceMatrix.version,bufferVersion);
  update(1);assert.equal(draw.count,1);
  assert(draw.boundingSphere!.radius<initialRadius);
  const transform=new Matrix4();draw.getMatrixAt(0,transform);
  assert.deepEqual(transform.elements,objects[1].mesh.matrixWorld.elements.map(Math.fround));
  update(2);assert(!draw.visible);
  update(0);assert(draw.visible&&draw.count===2);
  const inst=new InstancedMesh(geo,mat,12);
  for(let i=0;i<12;i++)inst.setMatrixAt(i,new Matrix4().makeTranslation(i,0,0));
  inst.position.y=3;inst.updateMatrixWorld(true);
  batches.submit(streetSource(inst)!);batches.flush();
  const larger=batches.children[0] as InstancedMesh;
  assert.equal(larger.count,12);
  larger.getMatrixAt(11,transform);
  assert.deepEqual(new Vector3().setFromMatrixPosition(transform).toArray(),[11,3,0]);
  inst.setColorAt(0,new Color('red'));
  assert(!streetSource(inst));
  for(const {mesh,cleanup} of objects){cleanup();assert(mesh.visible)}
  batches.dispose();assert(!batches.children.length);
  inst.dispose();geo.dispose();mat.dispose();
  console.log('Street instance visibility, buffer reuse, growth, color guards and restoration passed');
}

for(const category of ['truck','pickup'] as const){
  const saved={cargo:{category,pos:{x:4,y:0,z:1},yaw:0,health:68,fuel:43}};
  const recovered=createInitialFleetMap(saved).cargo;
  assert(recovered.x>=320 && recovered.fuel===43 && recovered.health===68);
  assert.equal(createInitialFleetMap(saved,'cargo').cargo.x,4);
}
