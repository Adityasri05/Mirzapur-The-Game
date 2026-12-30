import assert from 'node:assert/strict';
import {createAnimals,advanceAnimal,species} from './src/world/fauna';
import {reserve,ridgeHeight,forest,edge} from './src/world/outerWorld';
import {immersionAt} from './src/world/roadNetwork';
const all=createAnimals();
assert.equal(new Set(all.map(a=>a.kind)).size,species.length);
const tiger=all[0];
let damage=0;
for(let i=0;i<200;i++)damage+=advanceAnimal(tiger,.05,i*.05,917,4,false);
assert(damage>=17);
for(const a of all.filter(a=>a.wild)){
  for(let i=0;i<500;i++){
    const hit=advanceAnimal(a,.05,i*.05,i<200?0:a.x+2,i<200?0:a.z+2,true);
    assert.equal(hit,0);
    assert(reserve(a.x,a.z),a.kind+' escaped');
  }
}
assert.equal(immersionAt(1000,-556),1);
assert.equal(ridgeHeight(-1110,-556),0);
assert(ridgeHeight(0,edge)>10);
const trees=forest().flatMap(s=>s.trunks);
assert(trees.every(t=>Math.abs(t[2]+556)>35));
console.log({animals:all.length,trees:trees.length,attackDamage:damage});
