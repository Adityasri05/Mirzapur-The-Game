export const radius=1440;
export const hubs=['Vindhya South','Purab Junction','North Campus','Pashchim Road'];
export const dwell=12, period=60;
export function point(i:number,x=0,z=0){
  const a=i*Math.PI/2;
  return {x:Math.sin(a)*(radius+z)+Math.cos(a)*x,z:Math.cos(a)*(radius+z)-Math.sin(a)*x};
}
export function service(seconds:number,id:number){
  const step=Math.floor(seconds/period),t=seconds-step*period;
  const stop=(step+id)%4;
  const f=Math.max(0,(t-dwell)/(period-dwell));
  // Constant cruise with five seconds of acceleration and braking.
  const k=.11;
  const distance=f<k?f*f/(2*k):f>1-k?1-k-(1-f)**2/(2*k):f-k/2;
  const index=stop+distance/(1-k);
  return {...point(index),index,stop,parked:t<dwell,remaining:Math.ceil(period-t)};
}
// Terminals sit between the rail districts, on the outer side of the line.
export const approachRadius=radius+44;
export function onRegionalBridge(x:number,z:number){
  if(Math.abs(z+556)>48)return false;
  const r=Math.hypot(x,z);
  return Math.abs(r-radius)<=2.75||(x<0&&Math.abs(r-approachRadius)<=5.5);
}
export const airports=[1,3] as const;
export const airportName=(i:number)=>i===1?'East Airport':'West Airport';
export const airportYaw=(i:number)=>(i-.5)*Math.PI/2;
export const airportPoint=(i:number,x=0,z=0)=>point(i-.5,x,z+22);
export function air(seconds:number,id:number){
  const step=Math.floor(seconds/period),t=seconds-step*period;
  const stop=(step+id)%2?3:1;
  const elapsed=Math.max(0,(t-dwell)/(period-dwell));
  const k=.12;
  const f=(elapsed<k?elapsed**2/(2*k):elapsed>1-k?1-k-(1-elapsed)**2/(2*k):elapsed-k/2)/(1-k);
  // Roll straight along the runway before turning toward the other airport.
  const u=Math.max(0,Math.min(1,(f-.12)/.76));
  const a=u*Math.PI;
  const b=Math.PI*f;
  const sign=stop===1?1:-1;
  const along=sign*(radius+100)*Math.cos(a),cross=sign*400*Math.sin(b);
  return {x:(along-cross)*Math.SQRT1_2,z:(along+cross)*Math.SQRT1_2,
    pitch:-.12*Math.sin(b*2),bank:-.24*Math.sin(a*2),
    y:Math.pow(Math.sin(b),2)*117, yaw:Math.atan2(-sign*(radius+100)*Math.sin(a),sign*304*Math.cos(b))-Math.PI/4,
    stop,parked:t<dwell,remaining:Math.ceil(period-t)};
}
// Each rider keeps the same vehicle and slot from boarding to arrival.
export function commuter(seconds:number,airport:boolean,hub:number,slot:number){
  const phase=seconds%period, leg=Math.floor(seconds/period);
  const size=airport?2:4;
  const stop=airport?(hub-1)/2:hub;
  const vehicle=((stop-leg)%size+size)%size;
  const offset=slot*.72;
  const boarding=phase>=5+offset;
  const progress=boarding?(phase-5-offset)/4.6:(phase-offset)/4;
  return {vehicle,slot,boarding,visible:progress>=0&&progress<1,atGate:boarding?progress:1-progress};
}
export const transit={waiting:-1,time:0,ride:'' as ''|'rail'|'air'|'heli',id:0,origin:0,heading:0,height:0,x:0,z:0,speed:0};
export const civic=['District Magistrate Office','East Police Station','Mirzapur College','West Police Station'];
export const houses=hubs.flatMap((_,i)=>Array.from({length:8},(_,j)=>{
  const x=-65+j*17+(j>=6?21:0),z=-33;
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
