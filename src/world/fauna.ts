import {reserve,seeded,ghatX} from './outerWorld';
export const species=['tiger','lion','hyena','zebra','deer','dog','cat','bird','cow','buffalo'] as const;
export type Species=typeof species[number];
export function createAnimals(){
  const rand=seeded(8245);
  function make(kind:Species,x:number,z:number){
    return {seed:rand()*6.28,calf:false,moving:true,kind,x,z,hx:x,hz:z,angle:rand()*Math.PI*2,phase:rand()*6,cooldown:0,call:rand()*4,
      wild:species.indexOf(kind)<5,predator:species.indexOf(kind)<3};
  }
  const list=[make('tiger',1228,16),make('deer',1210,-21),make('zebra',1230,-29),make('lion',-1225,12),make('hyena',-1250,-15)];
  for(let i=0;i<560;i++){
    const a=rand()*Math.PI*2,r=1150+rand()*375,x=r*Math.cos(a),z=r*Math.sin(a);
    if(reserve(x,z))list.push(make(species[i%8<5?i%8:4],x,z));
  }
  // Dog and cat territories on clear patches of pavement.
  for(const [x,z,cx,cz] of [
    [-3,10,-13,8.7],[10,-9,10,-13.7],[-27,10,-32,10.7],[35,9,29,8.7],
    [114,-9,98,-8.7],[-113,-12,-108,-8.7],[-149,-10,-157,-8.7],[137,82,131,81.7],
    [652,-467,648,-466.7],[173,200,158,202.7],[-281,-9,-297,-8.7],[-97,-98,-102,-98.7],[49,-310,39,-307.7]
  ]){
    list.push(make('dog',x,z),make('cat',cx,cz));
    for(let j=0;j<5;j++)list.push(make('bird',x+rand()*26,z+rand()*20));
  }
  for(const [x,z] of [[-42,12],[49,-11],[177,447],[-316,523],[397,582],[-552,400],[-651,-262],[692,104],[356,-631]]){
    for(const kind of ['cow','buffalo'] as const){
      const offset=kind==='cow'?0:7;
      list.push(make(kind,x+offset,z),{...make(kind,x+offset+3.5,z+(x===49||x===-552?0:2)),calf:true});
    }
  }
  return list;
}
export type Animal=ReturnType<typeof createAnimals>[number];
export function advanceAnimal(a:Animal,dt:number,t:number,x:number,z:number,protectedTarget:boolean){
  const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz);
  const chase=a.predator&&!protectedTarget&&reserve(x,z)&&d<38;
  const flee=a.wild&&!a.predator&&d<18;
  const bird=a.kind==='bird';
  const cat=a.kind==='cat',dog=a.kind==='dog';
  const range=bird?14:a.wild?8:dog?1.52:cat?1.04:.84;
  const clock=t*(bird?.25:cat?.43:dog?.31:a.wild?.18:.14)+a.seed;
  const resting=!bird&&!a.wild&&Math.sin(clock*1.72)<(cat?.26:dog?-.78:.45);
  const heading=chase||flee?Math.atan2(dx,dz)+(flee?Math.PI:0):
    Math.atan2(a.hx+range*Math.sin(clock)-a.x,a.hz+range*Math.cos(clock*1.17)*(a.wild||bird?1:.37)-a.z);
  if(!resting)a.angle+=Math.atan2(Math.sin(heading-a.angle),Math.cos(heading-a.angle))*Math.min(1,dt*6);
  const speed=chase?(d>1.35?5.6:0):flee?5:bird?3.6:resting?0:a.wild?1.1:dog?1.12:cat?.68:.35;
  a.moving=speed>0;
  if(a.moving)a.phase+=dt*(bird?12:2+speed*2.4);
  const nx=a.x+Math.sin(a.angle)*speed*dt,nz=a.z+Math.cos(a.angle)*speed*dt;
  if(a.wild?reserve(nx,nz):Math.hypot(nx-a.hx,nz-a.hz)<range+(bird?1:.26)){a.x=nx;a.z=nz;}
  else a.angle=Math.atan2(a.hx-a.x,a.hz-a.z);
  a.call-=dt;a.cooldown-=dt;
  if(chase&&d<1.75&&a.cooldown<=0){
    a.cooldown=2.2;
    return a.kind==='hyena'?9:17;
  }
  return 0;
}

export function crocodilePatrol(i:number,t:number){
  const home=i*9;
  if(i%11||Math.abs(home-ghatX)<280)return;
  const u=t*.13+i;
  return {x:home+13*Math.sin(u),z:-556+17*Math.cos(u),yaw:Math.atan2(13*Math.cos(u),-17*Math.sin(u))};
}
