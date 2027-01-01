import {civicX,districtOffset,airportName,airportPoint,hubs,point,civic} from '../../world/transit';
import {venues} from '../../world/venues';
import {LANDMARK_LOCATIONS as town} from '../../data/worldLayout';

// Shared, upright vector strokes for both canvases, independent of OS fonts.
const symbols={
  home:'M-7 0L0 -6L7 0 M-5 -1V6H-2V2H2V6H5V-1',
  clinic:'M-2 -6H2V-2H6V2H2V6H-2V2H-6V-2H-2Z',
  pharmacy:'M-5 0L0 -5Q6 -8 5 0L0 5Q-7 8 -5 0ZM-3 -3L3 3',
  school:'M-7 -2L0 -6L7 -2L0 2ZM-4 0V4Q0 7 4 4V0M7 -2V4',
  library:'M0 5Q-3 2 -6 3V-5Q-3 -6 0 -3Q3 -6 6 -5V3Q3 2 0 5V-3',
  mall:'M-5 -2H5L6 6H-6ZM-2 0V-4Q0 -8 2 -4V0',
  shop:'M-6 0L-4 -5H4L6 0ZM-5 0V6H5V0M-1 6V2H2V6',
  food:'M-4 -6V6M-6 -6V-2H-2V-6M4 6V-6Q0 -3 1 1H4',
  cinema:'M-6 -5H6V5H-6ZM-2 -2L2 0L-2 2Z',
  fuel:'M-6 6H2M-5 5V-6H1V5M-5 -1H1M1 1H3V4Q6 6 6 3V-2L4 -5',
  park:'M0 -6L-6 3H6ZM0 3V6',
  office:'M-5 6V-6H5V6ZM-2 -3H2M-2 0H2M-2 3H2',
  parking:'M-3 6V-6H1Q7 -3 1 1H-3',
  police:'M0 -6L6 -4V0Q5 4 0 6Q-5 4 -6 0V-4Z',
  mansion:'M-6 6H6M-4 3V-1M0 3V-1M4 3V-1M-6 -2H6L0 -6Z',
  tea:'M-6 0H3V4Q0 8 -6 4ZM3 0Q9 1 3 4M-3 -3V-6M1 -3V-6',
  clock:'M0 -6A6 6 0 1 0 .01 -6M0 -4V0L3 2',
  rail:'M-5 -6H5V3H-5ZM-5 -1H5M-2 3L-5 6M2 3L5 6',
  air:'M0 -7L1 -2L7 2L1 1V5L3 7H-3L-1 5V1L-7 2L-1 -2Z',
  ghat:'M-6 1H-2V-2H2V-5H6M-6 5Q-3 2 0 5T6 5',
};
type Kind=keyof typeof symbols;
const paths=new Map<Kind,Path2D>();
const places:[Kind,number,number,string][]=[
  ...hubs.flatMap((name,i):[Kind,number,number,string][]=>{
    const a=point(i),b=point(i,0,78),c=point(i,civicX(i),26+districtOffset(i));
    if(i%2)return [['police',c.x,c.z,civic[i]]];
    return [['rail',a.x,a.z,name],['air',b.x,b.z,'Helipad'],['office',c.x,c.z,civic[i]]];
  }),
  ['air',airportPoint(1,0,46).x,0,airportName(1)],
  ['home',-24,16.2,'Chowk House'],['ghat',665,-515,'Ganga Ghat'],
  ...venues.map(({category,activity:a}):[Kind,number,number,string]=>[category,a.pos.x,a.pos.z,a.name]),
  ['police',town.policeStation.x,town.policeStation.z,'Thana'],
  ['mansion',town.haveliCenter.x,town.haveliCenter.z,'Haveli'],
  ['tea',town.teaStall.x,town.teaStall.z,'Tea Stall'],
  ['clock',town.ghantaGhar.x,town.ghantaGhar.z,'Ghanta Ghar'],
  ['shop',town.marketplace.x,town.marketplace.z,'Bazaar']
];
export function drawPlaces(ctx:CanvasRenderingContext2D,project:(x:number,z:number)=>{x:number;y:number},scale:number,radar=false,activities=true){
  const used:{x:number;y:number}[]=[];
  for(const [kind,x,z,label] of places){
    const home=kind==='home';
    if(!home&&!activities)continue;
    const p=project(x,z);
    if(p.x< -15||p.y< -15||p.x>ctx.canvas.width+15||p.y>ctx.canvas.height+15)continue;
    const r=radar?(home?9:7):home?11:scale>.55?9:7;
    if(used.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<r*2+2))continue;
    used.push(p);
    let icon=paths.get(kind);
    if(!icon){icon=new Path2D(symbols[kind]);paths.set(kind,icon)}
    ctx.save();ctx.translate(p.x,p.y);
    ctx.fillStyle=home?'#ffce6a':kind==='clinic'?'#a73742':'#103d43';
    ctx.strokeStyle=home?'#39230e':'#ffeecd';ctx.lineWidth=1.3;
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(!radar&&(home||scale>2.8)){
      ctx.font='bold 11px sans-serif';ctx.textAlign='center';
      ctx.lineWidth=3;ctx.strokeStyle='#141618';ctx.strokeText(label,0,r+13);
      ctx.fillStyle='#ffedbb';ctx.fillText(label,0,r+13);
    }
    ctx.scale(r/10,r/10);ctx.lineJoin='round';ctx.lineCap='round';
    ctx.strokeStyle=home?'#342517':'#fff';ctx.lineWidth=2;ctx.stroke(icon);ctx.restore();
  }
}
