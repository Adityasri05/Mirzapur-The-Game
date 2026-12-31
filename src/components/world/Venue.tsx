import {VendorCart} from './AmbientProps';
import * as THREE from 'three';
import { getSharedStandardMaterial as paint,getSharedTexturedMaterial,getSharedUnitGeo as geo } from '../../engine/materialRegistry';
import type {ChunkStructureDef} from '../../types/game';
import {venueById} from '../../world/venues';
import {shell,streetMap} from './streetArt';

function fascia(s:ChunkStructureDef) {
  return getSharedTexturedMaterial('front_'+s.id,()=>{
    const c=document.createElement('canvas');
    c.width=1024;c.height=160;
    const g=c.getContext('2d')!;
    g.fillStyle=s.trimColor;g.fillRect(0,0,1024,160);
    g.strokeStyle='#ffce79';g.lineWidth=4;g.strokeRect(9,9,1006,142);
    g.fillStyle='#fff6db';g.textAlign='center';g.font='bold 74px Georgia';
    g.fillText(s.label.toUpperCase(),512,95,950);
    g.font='bold 28px Arial';
    g.fillText('M I R Z A P U R    /    '+venueById.get(s.id)!.activity.shortLabel.toUpperCase(),512,135);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
    return new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0x777777});
  });
}

export function Venue({s,detail,shadow}:{s:ChunkStructureDef;detail:boolean;shadow:boolean}) {
  const category=venueById.get(s.id)!.category;
  const {width:w,height:h,trimColor:accent}=s;
  const ivory='#f7ead4', glass='#254254';
  const parts:React.ReactNode[]=[];
  function box(x:number,y:number,z:number,a:number,b:number,d:number,color:string,tilt=0) {
    parts.push(<mesh key={parts.length} geometry={geo('box')} material={paint({color})}
      position={[x,y,z]} scale={[a,b,d]} rotation={[0,0,tilt]} castShadow={shadow && b>.2} receiveShadow />);
  }
  const park=category==='park',fuel=category==='fuel',cinema=category==='cinema';
  const signY=category==='parking'?4:park?3:fuel?h:cinema?5.6:3.9;
  const signZ=category==='parking'?6:park?-6:fuel?7.1:7.55;
  box(0,park?.048:.01,2,w+.8,.012,18,park?'#45914e':'#baae98');
  if(category==='parking'){
    box(0,.032,0,w,.038,14,'#575a59');
    for(let i=-3;i<=3;i++){
      box(i*3,.058,-2,.115,.012,8,ivory);
      if(i<3)box(i*3+1.5,.14,-5,2.1,.22,.26,'#dab44d');
    }
    for(const side of [-1,1])box(side*7,2,6,.16,4,.16,glass);
  }else if(park){
    for(const side of [-1,1]){
      box(side*10,.073,0,.08,.01,12,ivory);
      box(0,.073,side*6,20,.01,.08,ivory);
      for(const end of [-1,1])box(side*10,1.2,end*2,.12,2.4,.12,ivory);
      box(side*10,2.4,0,.12,.12,4.1,ivory);
      box(side*4.5,1.5,-6,.1,3,.1,glass);
      box(side*7,.48,7,3,.18,.64,'#975534');
      for(const end of [-1,1])box(side*7+end,.22,7,.15,.44,.46,glass);
    }
    box(0,.073,0,.09,.01,12,ivory);
    if(detail)for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      parts.push(<mesh key={'arc'+i} geometry={geo('box')} material={paint({color:ivory})}
        position={[2.3*Math.cos(a),.073,2.3*Math.sin(a)]} rotation={[0,-a,0]} scale={[.08,.01,.62]}/>);
    }
    parts.push(<mesh key="ball" geometry={geo('sphere10')} material={paint({color:'#ffb042'})} position={[1,.16,-1]} scale={.15}/>);
  }else if(fuel){
    box(0,h,0,w,.7,14,accent);
    for(const side of [-1,1]){
      for(const end of [-1,1])box(side*w*.36,h/2,end*4.76,.45,h,.45,ivory);
      box(side*3,1,0,1.1,2,.7,accent);
      box(side*3,1.5,.36,.88,.62,.04,glass);
      box(side*3,1.55,.4,.6,.2,.04,'#aaffae');
    }
  }else{
    parts.push(<mesh key="shell" geometry={shell} material={getSharedTexturedMaterial('venueWall'+h,()=>
      new THREE.MeshStandardMaterial({map:streetMap(Math.round(h/4)),color:s.color}))}
      position={[0,h/2,0]} scale={[w,h,14]} castShadow={shadow} receiveShadow/>);
    box(0,h,0,w+.5,.46,14.6,accent);
    box(0,1.65,7.08,w-.6,3.25,.15,glass);
    box(0,3,7.75,w+.25,.22,2.2,accent);
    box(0,.14,7.75,5,.27,1.6,ivory);
    for(const side of [-1,1]){
      box(side*1,1.54,7.21,1.88,2.55,.08,'#57828b');
      box(side*.18,1.42,7.29,.06,.66,.07,ivory);
      box(side*(w/2-.5),h/2,7.15,.74,h,.48,accent);
      if(cinema){
        box(side*6,1.55,7.24,2.3,2.86,.1,'#ecac48');
        box(side*6,1.55,7.31,2,2.58,.06,accent);
        box(side*6,1.55,7.36,1.35,1.35,.05,'#efad47',Math.PI/4);
      }
    }
    if(h>6){
      box(0,h-2.3,7.12,w-2,3.2,.22,cinema?accent:glass);
      for(let i=-w/2+2;i<w/2;i+=2)box(i,h-2.3,7.3,.17,3.3,.2,ivory);
      box(-w*.26,h+.92,-2,5,1.84,5,ivory);
    }
    if(category==='school'){
      // Covered verandah, railing, school colours and a rooftop clock.
      for(let i=-4;i<=4;i++){
        box(i*2.12,6.6,7.54,.18,4.7,.34,ivory);
        if(i)box(i*2.12,1.56,8.57,.24,3,.24,accent);
      }
      box(0,5.04,7.68,w,.28,1.58,ivory);
      box(0,5.94,8.32,w,.12,.12,accent);
      box(0,h+.62,6.38,3.45,3.6,2.1,accent);
      parts.push(<mesh key="clock" geometry={geo('sphere10')} material={paint({color:ivory})}
        position={[0,h+.62,7.5]} scale={[1.28,1.28,.13]}/>);
      box(.3,h+.76,7.67,.75,.1,.05,glass,.43);
      box(0,h+1.08,7.68,.09,.93,.06,glass);
      for(const side of [-1,1]){
        box(side*7,1,8.95,5.8,.86,.13,'#d39845');
        box(side*7,.41,8.91,5.8,.82,.31,accent);
        box(side*7,1.49,8.95,6,.16,.31,ivory);
      }
    }
    if(category==='library'||category==='food'){
      for(const side of [-1,1]){
        box(side*4.35,1.48,7.35,3.7,2.48,.2,'#472e23');
        for(let r=0;r<3;r++){
          box(side*4.35,.59+r*.72,7.49,3.58,.08,.24,'#c39056');
          if(category==='library')for(let i=0;i<15;i++)
            box(side*4.35+i*.22-1.54,.93+r*.72,7.55,.17,.48+.05*(i%4),.12,
              [accent,'#bc4729','#cdac57','#3a7074',ivory][(i+r)%5]);
          else box(side*4.35,.96+r*.72,7.51,2.81-.51*(r%2),.066,.08,'#f6cc89');
        }
      }
    }
    if(category==='pharmacy'){
      box(-6,1.62,7.35,2,.51,.11,'#62f395');
      box(-6,1.62,7.35,.51,2,.11,'#62f395');
    }
    if(category==='clinic'){
      box(0,h-2,7.46,3.5,3.5,.2,ivory);
      box(0,h-2,7.62,2.6,.8,.14,accent);
      box(0,h-2,7.62,.8,2.6,.14,accent);
    }
    if(detail)for(let i=-w/2+2;i<=w/2-2;i+=2){
      box(i,1.5,7.2,.1,3,.14,ivory);
      if(h<6)box(i,2.82,8.77,1,.4,.12,ivory);
      if(cinema)box(i,3.35,8.7,1.4,.28,.11,'#ffc566');
    }
  }
  return <group position={[s.x,0,s.z]}>{parts}
    {detail && category==='shop' && <VendorCart x={-4.3} z={9.1} accent={accent} shadowsEnabled={shadow}/>}
    <mesh geometry={geo('plane')} material={fascia(s)} position={[0,signY,signZ]}
      scale={[park?10:Math.min(w-.5,14),park?1.45:1.8,1]}/>
  </group>;
}
