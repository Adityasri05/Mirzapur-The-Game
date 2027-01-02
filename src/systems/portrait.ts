import * as THREE from 'three';

// Original centimetre-scale portrait surfaces, authored in mm about the eye line.
// All features share a single vertex-coloured draw. Positive Z faces the viewer.
const cache = new Map<string, THREE.BufferGeometry>();
const {sin,cos,PI,abs,exp,sqrt}=Math;
const bell=(x:number,w:number)=>exp(-(x*x)/(w*w));
export const portraitFinish=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.74,side:THREE.DoubleSide});
export const complexion=(female:boolean,profile:number)=>(female?['#ac6d4d','#bd805d','#986249','#b17252']:['#a46949','#95573c','#965c43','#af7252'])[profile];
export function portrait(female:boolean,profile:number,compact=false,beard='none',braid=false){
  const key=[female,profile,compact,beard,braid].join('/');
  const existing=cache.get(key);
  if(existing)return existing;
  const pos:number[]=[],rgb:number[]=[],indices:number[]=[],blink:number[]=[];
  const skin=new THREE.Color(complexion(female,profile));
  const hair=new THREE.Color(profile===2?'#514840':'#211915');
  const dark=new THREE.Color('#291914'),lips=new THREE.Color(female?'#92443c':'#874736');
  const tmp=new THREE.Color();
  function point(x:number,y:number,z:number,c:THREE.Color,k=1,dy=0){
    pos.push(x*.001,y*.001,z*.001);rgb.push(c.r*k,c.g*k,c.b*k);blink.push(0,dy*.001,0);
  }
  function surface(w:number,h:number,fn:(u:number,v:number)=>void,reverse=false){
    const first=pos.length/3;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      fn(i/w,j/h);
      const a=first+j*(w+1)+i,b=a+w+1;
      if(i<w&&j<h)indices.push(...(reverse?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]));
    }
  }
  // Chin, mandibular angle, zygoma, temple and cranium.
  const rows=[[-111,9,70,45],[-104,34,91,12],[-91,49,96,-39],[-69,60,94,-63],
    [-42,68,95,-85],[-20,73,96,-98],[1,72,93,-104],[22,73,96,-107],
    [55,74,94,-103],[80,68,85,-92],[102,50,64,-68],[115,28,36,-39],[120,.5,0,-1]];
  function curve(y:number,i:number){
    let n=0;while(n<rows.length-2&&y>rows[n+1][0])n++;
    const a=rows[Math.max(0,n-1)][i],b=rows[n][i],c=rows[n+1][i],d=rows[Math.min(rows.length-1,n+2)][i];
    const t=(y-rows[n][0])/(rows[n+1][0]-rows[n][0]);
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  }
  const width=(y:number)=>curve(y,1)*(female?.958:1)*(1+[-.026,.038,.008,-.04][profile]*bell(y+66,40));
  function depth(x:number,y:number){
    const a=abs(x),q=Math.max(0,1-(a/width(y))**2);
    const orbital=bell(a-31,18);
    return curve(y,2)*q**.33 + (
      8*bell(a-42,22)*bell(y+20,18) - 6*orbital*bell(y,11) +
      (female?5:8)*orbital*bell(y-15,10) +
      (female?16:19)*bell(x,10)*bell(y+14,29) +
      (female?21:24)*bell(x,11)*bell(y+30,10) +
      13*bell(a-12,6)*bell(y+34,6) + 5*bell(x,26)*bell(y+57,19) +
      4*bell(x,19)*bell(y+89,11) - 3*bell(x,17)*bell(y+76,6)
    )*Math.min(1,q*4);
  }
  surface(compact?30:56,compact?26:50,(u,v)=>{
    const t=(u-.5)*2*PI,y=v*231-111,x=sin(t)*width(y),a=abs(x);
    const z=cos(t)>=0?depth(x,y):-curve(y,3)*cos(t);
    const shadow=bell(a-32,21)*bell(y+2,12);
    const stubble=!female&&z>0?bell(y+80,40)*(beard==='beard'?.78:.22):0;
    tmp.copy(skin).lerp(lips,.18*bell(a-42,18)*bell(y+22,16)).lerp(hair,stubble);
    point(x,y,z,tmp,(1-.35*shadow-.23*bell(y+104,9))*(.98+.035*sin(x*2+y*3)));
  });
  function oval(x:number,y:number,z:number,rx:number,ry:number,rz:number,color:THREE.Color,n=10){
    surface(n,6,(u,v)=>{
      const p=(v-.5)*PI,t=u*2*PI;
      point(x+rx*sin(t)*cos(p),y+ry*sin(p),z+rz*cos(t)*cos(p),color);
    });
  }
  const white=new THREE.Color('#8d7d74'),iris=new THREE.Color('#412b21');
  for(const s of [-1,1]){
    // Concha and helix.
    oval(s*71,-13,-3,12,30,14,skin);
    oval(s*76,-11,6,6,18,5,lips);
    oval(s*73,-16,10,4,11,4,skin);
    oval(s*10,-37,depth(10,-37),4,1.8,1.8,dark);
    const eye=(u:number)=>s*(31+13.7*u);
    const edge=(u:number)=>Math.max(0,1-u*u);
    const eyeDepth=(u:number)=>depth(eye(u),0)+3+4*edge(u);
    surface(24,8,(a,v)=>{
      const u=a*2-1,m=edge(u),y=m*(v*8-3.5),r=Math.hypot(u*13.7,y-.4);
      const c=r<3.5?dark:r<5.8?iris:r<6.5?dark:white;
      point(eye(u),y+u*1.3,eyeDepth(u)-y*y*.045,c,(.6+.4*m)*(v>.72?.46:.9),-y);
    },s<0);
    for(const top of [-1,1]){
      surface(20,5,(a,v)=>{
        const u=a*2-1,m=edge(u),e=(top>0?4.5:-3.5)*m,y=e+u*1.3+top*v*7;
        const x=eye(u),z=THREE.MathUtils.lerp(eyeDepth(u)+.55,depth(x,y)-1,v);
        point(x,y,z,v===0?dark:skin,v===.2?.7:1,-e*(1-v));
      },top*s<0);
    }
    surface(18,3,(a,v)=>{
      const x=s*(13+41*a),y=12+4*sin(a*PI)-a*2+(v-.5)*(female?4:7)*(1-a*a);
      point(x,y,depth(x,y)+.85,hair,.8+.5*v);
    },s<0);
  }
  for(const s of [-1,1]){
    surface(26,4,(a,v)=>{
      const u=a*2-1,x=u*25,y=-60+u*u*1.2+s*v*(1-u*u)*(s<0?7:4+2*bell(abs(x)-6,4));
      point(x,y,depth(x,y)+.8+3*(1-v*v)*(1-u*u),v===0?dark:lips,.82+.24*v);
    },s<0);
  }
  // Uneven hairline, tapered temples and combed ridges.
  surface(compact?32:68,compact?10:16,(u,v)=>{
    const t=(u-.5)*2*PI,f=cos(t),start=(braid?7:0)+-42+95*THREE.MathUtils.smoothstep(f,.06,female?.84:.55)+6*sin(4*t+profile)+2*cos(11*t);
    const y=start+(120-start)*sin(v*PI/2),wave=sin(35*t+v*7);
    const lift=1+(.04+.055*sin(v*PI)+.017*wave)*(female?.86:1);
    point(sin(t)*width(y)*lift+5*sin(v*PI),y+v*(female?5:11)+2*wave*sin(v*PI),
      (f>=0?curve(y,2)*f**.66:-curve(y,3)*f)*lift,hair,1+.29*wave);
  });
  if(female){
    if(braid){
      for(let i=0;i<7;i++)oval(6*sin(i*3),-12-23*i,-99+3*i,24-i,28,21-i,hair,8);
    }else oval(0,4,-98,47,47,42,hair,16);
  }
  // Fit a short neck core into the hoodie opening under the turning jaw.
  if(!female)oval(0,-95,-7,56,58,58,skin.clone().multiplyScalar(.68),16);
  // Overlapping swept locks follow the frontal hairline.
  for(let i=-4;i<=4;i++){
    const x=i*12;
    const y=65+5*sin(i*.9+profile)+(braid?7:0);
    const z=depth(x,y);
    surface(compact?3:5,compact?3:6,(u,v)=>{
      const dx=8*sin(u*PI)*cos(v*PI/2);
      point(x*(1-.28*v)+(u-.5)*16+v*(female?i*.9:12),y-9+v*39+3*cos(u*PI),
        z-50*v*v+dx+2*sin(PI*v),hair,.7+.6*u);
    });
  }
  const g=new THREE.BufferGeometry();
  for(const [name,values] of [['position',pos],['color',rgb]] as const)g.setAttribute(name,new THREE.Float32BufferAttribute(values,3));
  g.setIndex(indices);g.computeVertexNormals();
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new THREE.Float32BufferAttribute(blink,3)];
  cache.set(key,g);
  return g;
}

// Cut only the central head region in bind space. Preserve shoulder vertices,
// all joint attributes and the unmodified geometry for distant actors.
const collars=new WeakMap<THREE.BufferGeometry,THREE.BufferGeometry>();
export function belowJaw(source:THREE.BufferGeometry,matrix?:THREE.Matrix4){
  const cached=collars.get(source);if(cached)return cached;
  const g=source.clone(),p=g.attributes.position,idx=g.index!;
  const v=new THREE.Vector3(),keep:number[]=[];
  const remove=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    if(matrix)v.applyMatrix4(matrix);
    if(!matrix && v.y>1.455 && v.y<=1.548){
      p.setY(i,v.y+Math.min(.056,(v.y-1.455)*.85));
    }
    if(!matrix && v.y>1.31 && v.y<1.45){
      const weight=THREE.MathUtils.smoothstep(v.y,1.31,1.39);
      p.setXYZ(i,v.x*(1-.12*weight),v.y-.035*weight,v.z*.90);
    }
    remove[i]=+(v.y>(matrix?-.052:1.548)&&Math.abs(v.x)<.145);
  }
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    if(!remove[a]&&!remove[b]&&!remove[c])keep.push(a,b,c);
  }
  g.setIndex(keep);collars.set(source,g);return g;
}
