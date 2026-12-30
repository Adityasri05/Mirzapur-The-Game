import {reserve,seeded} from './outerWorld';
export const species=['tiger','lion','hyena','zebra','deer','dog','cat','bird'] as const;
export type Species=typeof species[number];
export function createAnimals(){
  const rand=seeded(8245);
  function make(kind:Species,x:number,z:number){
    return {kind,x,z,hx:x,hz:z,angle:rand()*Math.PI*2,phase:rand()*6,cooldown:0,call:rand()*4,
      wild:species.indexOf(kind)<5,predator:species.indexOf(kind)<3};
  }
  const list=[make('tiger',928,16),make('deer',910,-21),make('zebra',930,-29),make('lion',-925,12),make('hyena',-950,-15)];
  for(let i=0;i<560;i++){
    const a=rand()*Math.PI*2,r=850+rand()*248,x=r*Math.cos(a),z=r*Math.sin(a);
    if(reserve(x,z))list.push(make(species[i%8<5?i%8:4],x,z));
  }
  for(const [x,z] of [[-6,7],[8,-7],[-27,10],[34,8],[102,-9],[-104,-9],[-153,-10],[136,81],[653,-466],[164,203],[-293,-9],[-98,-99],[42,-310]]){
    list.push(make('dog',x,z),make('cat',x+3,z+.4));
    for(let j=0;j<5;j++)list.push(make('bird',x+rand()*26,z+rand()*20));
  }
  return list;
}
export type Animal=ReturnType<typeof createAnimals>[number];
export function advanceAnimal(a:Animal,dt:number,t:number,x:number,z:number,protectedTarget:boolean){
  const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz);
  const chase=a.predator&&!protectedTarget&&reserve(x,z)&&d<38;
  const flee=a.wild&&!a.predator&&d<18;
  const bird=a.kind==='bird';
  const range=bird?14:a.wild?8:1.7;
  const heading=chase||flee?Math.atan2(dx,dz)+(flee?Math.PI:0):
    Math.atan2(a.hx+range*Math.sin(t*.25+a.hx)-a.x,a.hz+range*Math.cos(t*.25+a.hz)-a.z);
  a.angle+=Math.atan2(Math.sin(heading-a.angle),Math.cos(heading-a.angle))*Math.min(1,dt*6);
  const speed=chase?(d>1.35?5.6:0):flee?5:bird?3.6:a.wild?1.1:.55;
  a.phase+=dt*(bird?12:2+speed*2.4);
  const nx=a.x+Math.sin(a.angle)*speed*dt,nz=a.z+Math.cos(a.angle)*speed*dt;
  if(a.wild?reserve(nx,nz):Math.hypot(nx-a.hx,nz-a.hz)<range+1){a.x=nx;a.z=nz;}
  else a.angle=heading+Math.PI;
  a.call-=dt;a.cooldown-=dt;
  if(chase&&d<1.75&&a.cooldown<=0){
    a.cooldown=2.2;
    return a.kind==='hyena'?9:17;
  }
  return 0;
}
