import {ROAD_LINES,type RoadLineDef} from './roadNetwork';
import {accessRoads} from './transit';

type Point={x:number;z:number};
type Node=Point&{edges:Map<Node,number>};
export const mappedRoads:RoadLineDef[]=[...ROAD_LINES,...accessRoads.map(([x,z,u,v,width],id):RoadLineDef=>{
  const ew=z===v;
  return {id:'approach'+id,label:id===0?'Airport Road':'Station Road',tier:'secondary',
    orientation:ew?'ew':'ns',coord:ew?z:x,from:ew?Math.min(x,u):Math.min(z,v),to:ew?Math.max(x,u):Math.max(z,v),width};
})];
const at=(r:RoadLineDef,t:number):Point=>r.orientation==='ew'?{x:t,z:r.coord}:{x:r.coord,z:t};
const axis=(r:RoadLineDef,p:Point)=>r.orientation==='ew'?p.x:p.z;
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const weight=(r:RoadLineDef)=>r.tier==='lane'?1.35:r.tier==='highway'?.85:1;

// Split at actual crossings and shared endpoints, including collinear approaches.
function buildGraph(){
  const nodes=new Map<string,Node>();
  const lines=mappedRoads.map(r=>{
    const cuts=new Set([r.from,r.to]);
    for(const q of mappedRoads){
      if(q.orientation===r.orientation){
        if(q.coord===r.coord)for(const t of [q.from,q.to])if(t>r.from&&t<r.to)cuts.add(t);
      }else if(q.coord>=r.from&&q.coord<=r.to&&r.coord>=q.from&&r.coord<=q.to)cuts.add(q.coord);
    }
    const list=[...cuts].sort((a,b)=>a-b).map(t=>{
      const p=at(r,t),k=p.x+','+p.z;
      if(!nodes.has(k))nodes.set(k,{...p,edges:new Map()});
      return nodes.get(k)!;
    });
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i],cost=dist(a,b)*weight(r);
      a.edges.set(b,cost);b.edges.set(a,cost);
    }
    return {r,list};
  });
  return lines;
}
let graph:ReturnType<typeof buildGraph>|undefined;
function snap(p:Point){
  graph??=buildGraph();
  let best=Infinity,result:{point:Point;r:RoadLineDef;a:Node;b:Node}|undefined;
  for(const {r,list} of graph){
    const t=Math.max(r.from,Math.min(r.to,axis(r,p))),point=at(r,t),d=dist(point,p);
    if(d>=best)continue;
    let i=1;while(i<list.length-1&&axis(r,list[i])<t)i++;
    best=d;result={point,r,a:list[i-1],b:list[i]};
  }
  return result!;
}

let cached:{start:Point;goal:Point;path:Point[]}|undefined;
export function streetRoute(start:Point,goal:Point):Point[]{
  if(cached&&dist(start,cached.start)<3&&dist(goal,cached.goal)<.01)return cached.path;
  const s=snap(start),g=snap(goal);
  const save=(path:Point[])=>{
    cached={start:{x:start.x,z:start.z},goal:{x:goal.x,z:goal.z},path};
    return path;
  };
  if(s.a===g.a&&s.b===g.b)return save([s.point,g.point]);
  const cost=new Map<Node,number>(),prev=new Map<Node,Node>(),open=new Set<Node>();
  for(const node of [s.a,s.b]){
    cost.set(node,dist(node,s.point)*weight(s.r));open.add(node);
  }
  let end:Node|undefined,best=Infinity;
  while(open.size){
    let next:Node|undefined,score=Infinity;
    for(const n of open){
      const f=cost.get(n)!+.85*dist(n,g.point);
      if(f<score){next=n;score=f}
    }
    if(!next||score>=best)break;
    open.delete(next);
    const d=cost.get(next)!;
    if(next===g.a||next===g.b){
      const total=d+dist(next,g.point)*weight(g.r);
      if(total<best){best=total;end=next}
    }
    for(const [n,w] of next.edges){
      if(d+w>=(cost.get(n)??Infinity))continue;
      cost.set(n,d+w);prev.set(n,next);open.add(n);
    }
  }
  if(!end)return save([]);
  const path=[g.point];
  for(let n:Node|undefined=end;n;n=prev.get(n))path.push({x:n.x,z:n.z});
  path.push(s.point);
  return save(path.reverse());
}

export function drawRoute(ctx:CanvasRenderingContext2D,start:Point,goal:Point,project:(x:number,z:number)=>{x:number;y:number}){
  const path=streetRoute(start,goal);
  if(!path.length)return;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();
  for(const p of path){const q=project(p.x,p.z);ctx.lineTo(q.x,q.y)}
  ctx.strokeStyle='#092f3a';ctx.lineWidth=4;ctx.stroke();
  ctx.strokeStyle='#52d8ed';ctx.lineWidth=2.25;ctx.stroke();
  ctx.setLineDash([3,4]);ctx.lineWidth=1.3;ctx.beginPath();
  for(const [p,q] of [[start,path[0]],[path[path.length-1],goal]]){
    const a=project(p.x,p.z),b=project(q.x,q.z);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  }
  ctx.stroke();ctx.restore();
}
