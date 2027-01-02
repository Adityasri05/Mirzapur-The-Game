export const radius=960;
export const stations=[0,2] as const;
export const crossingX=(i:number)=>i===0?-42:42;
export const districtOffset=(i:number)=>i%2?-132:0;
export const civicX=(i:number)=>i===0?38:-38;
export const accessRoads=[
  [600,0,radius+44,0,12],
  [-42,600,-42,radius-40,10],
  [-180,-592,-180,-660,10],
  [-185,-660,-37,-660,10],
  [-42,-660,-42,-radius+40,10],
] as const;
export function onTransportGround(x:number,z:number){
  if(x<0&&Math.abs(Math.hypot(x,z)-radius)<5)return true;
  if(x>radius+16&&x<radius+120&&Math.abs(z)<263)return true;
  if(Math.abs(x)<98&&Math.abs(Math.abs(z)-radius)<100)return true;
  if(Math.abs(z)<98&&Math.abs(Math.abs(x)-(radius-132))<65)return true;
  for(const [a,b,c,d,w] of accessRoads){
    const pad=w/2+2;
    if(x>=Math.min(a,c)-pad&&x<=Math.max(a,c)+pad&&z>=Math.min(b,d)-pad&&z<=Math.max(b,d)+pad)return true;
  }
  return false;
}
export const hubs=['Vindhya South','East Precinct','North Campus','West Precinct'];
export const dwell=12, period=60;
export function point(i:number,x=0,z=0){
  const a=i*Math.PI/2;
  return {x:Math.sin(a)*(radius+z)+Math.cos(a)*x,z:Math.cos(a)*(radius+z)-Math.sin(a)*x};
}
export function service(seconds:number,id:number){
  const step=Math.floor(seconds/period),t=seconds-step*period;
  const stop=(step%2)*2;
  const f=Math.max(0,(t-dwell)/(period-dwell));
  // Constant cruise with five seconds of acceleration and braking.
  const k=.11;
  const distance=f<k?f*f/(2*k):f>1-k?1-k-(1-f)**2/(2*k):f-k/2;
  const index=stop===0?4-2*distance/(1-k):2+2*distance/(1-k);
  return {...point(index),direction:stop===0?-1:1,index,stop,parked:t<dwell,remaining:Math.ceil(period-t)};
}
// Only the western semicircle carries rail traffic.
export function onRegionalBridge(x:number,z:number){
  return x<0&&Math.abs(z+556)<48&&Math.abs(Math.hypot(x,z)-radius)<=2.75;
}
export const airports=[1] as const;
export const airportName=(_i:number)=>'Mirzapur Airport';
export const airportYaw=(_i:number)=>Math.PI/2;
export const airportPoint=(_i:number,x=0,z=0)=>point(1,x,z+22);
export function air(seconds:number,id:number){
  const step=Math.floor(seconds/period),t=seconds-step*period;
  const stop=1;
  const elapsed=Math.max(0,(t-dwell)/(period-dwell));
  const k=.12;
  const f=(elapsed<k?elapsed**2/(2*k):elapsed>1-k?1-k-(1-elapsed)**2/(2*k):elapsed-k/2)/(1-k);
  // Roll straight along the runway before banking over the city and returning to the same runway.
  const u=Math.max(0,Math.min(1,(f-.065)/.87));
  const a=u*2*Math.PI,b=f*2*Math.PI;
  return {x:radius+100-925*(1-Math.cos(a)),z:610*Math.sin(b),
    pitch:-.14*Math.sin(b),bank:-.29*Math.sin(Math.PI*u),
    y:Math.sin(f*Math.PI)**2*130,yaw:Math.atan2(-925*Math.sin(a),.87*610*Math.cos(b)),
    stop,parked:t<dwell,remaining:Math.ceil(period-t)};
}
// Each rider keeps the same vehicle and slot from boarding to arrival.
export function boardingWait(seconds:number,station:number|null){
  const phase=seconds%period;
  const here=station===null||service(seconds,0).stop===station;
  if(here&&phase<dwell)return 0;
  return Math.ceil((here&&station!==null?2:1)*period-phase);
}
export function commuter(seconds:number,airport:boolean,hub:number,slot:number){
  const phase=seconds%period;
  const vehicle=0;
  const here=airport||hub===service(seconds,0).stop;
  const offset=slot*.72;
  const boarding=phase>=5+offset;
  const progress=boarding?(phase-5-offset)/4.6:(phase-offset)/4;
  return {vehicle,slot,boarding,visible:here&&progress>=0&&progress<1,atGate:boarding?progress:1-progress};
}
export const transit={waiting:-1,time:0,ride:'' as ''|'rail'|'air'|'heli',id:0,origin:0,departure:0,heading:0,height:0,x:0,z:0,speed:0};
export const civic=['District Magistrate Office','East Police Station','Mirzapur College','West Police Station'];
export const houses=hubs.flatMap((_,i)=>Array.from({length:8},(_,j)=>{
  const x=(-65+j*17+(j>=6?21:0)+(i===1?(j>=4?16:-2):0))*(i===0?-1:1),z=-33+districtOffset(i);
  const pos={...point(i,x,z+7.7),y:0};
  return {i,x,z,id:'regional_'+i+'_'+j,doorPos:pos,exitPos:pos,exitYaw:i*Math.PI/2+Math.PI,doorYaw:i*Math.PI/2,
    label:'Knock',districtId:'rural_farmland' as const,interiorId:j%2?'indigo_home' as const:'courtyard_home' as const};
}));
export function family(x:number,z:number){
  const n=Math.abs(Math.round(x*31+z*53));
  return {surname:['Yadav','Khan','Gupta','Verma','Singh','Ansari','Patel'][n%7],start:8+n%2,end:16+n%4,baby:n%5===0,child:n%2===0,elder:n%3===0};
}
export function visiting(x:number,z:number,hour:number){
  const f=family(x,z);
  return hour>=7&&hour<21&&(f.elder||hour<f.start||hour>=f.end);
}

// Ride state isn't serialized. Resume at the last safe boarding point.
export function boardingCheckpoint(){
  const {ride,origin}=transit;
  if(!ride)return null;
  const pos=ride==='air'?airportPoint(origin,0,56):point(origin,0,ride==='rail'?9:70);
  return {pos:{...pos,y:0},yaw:ride==='air'?airportYaw(origin):origin*Math.PI/2};
}
