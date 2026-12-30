import {useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';
import {liveWorld} from '../../systems/liveWorld';
import {npcSimEngine} from '../../systems/npcAi';
import {soundEngine} from '../../systems/audio';
import {useGameStore} from '../../store/useGameStore';
import {advanceAnimal,createAnimals,type Species} from '../../world/fauna';
import {reserve} from '../../world/outerWorld';

const fur:Record<Species,string>={lion:'#ca914a',tiger:'#df7927',hyena:'#95724b',deer:'#ac6740',zebra:'#eee5ce',dog:'#a36037',cat:'#80736a',bird:'#36414c'};
const dark='#241e1d', ivory='#f6dbad';
export function Wildlife(){
  const animals=useMemo(createAnimals,[]);
  const ref=useRef<THREE.InstancedMesh>(null), timer=useRef(0),nextSound=useRef(0);
  const part=useMemo(()=>new THREE.Object3D(),[]),color=useMemo(()=>new THREE.Color(),[]);
  useFrame((_,delta)=>{
    const mesh=ref.current!,st=useGameStore.getState();
    if(!mesh||st.phase!=='playing')return;
    const dt=Math.min(.05,delta),p=liveWorld.playerPos;
    const t=timer.current+=dt;
    let count=0;
    for(const a of animals){
      const d=Math.hypot(a.x-p.x,a.z-p.z);
      if(d>105)continue;
      let target=p, victim:string|undefined,nearest=liveWorld.inVehicle?38:d;
      if(a.predator)for(const n of npcSimEngine.records){
        if(!n.visible||n.defeated||!reserve(n.x,n.z))continue;
        const dist=Math.hypot(n.x-a.x,n.z-a.z);
        if(dist<nearest){nearest=dist;target={x:n.x,y:0,z:n.z};victim=n.def.id;}
      }
      const hit=advanceAnimal(a,dt,t,target.x,target.z,!victim&&liveWorld.inVehicle);
      if(hit){
        if(victim)npcSimEngine.applyDamageToNpc(victim,hit,a.x,a.z,2);
        else {st.damagePlayer(hit);st.pushToast('Wild '+a.kind+' attacked! Leave the forest.','danger');}
      }
      if(d<34&&(hit||a.call<0&&t>nextSound.current)){
        soundEngine.animalCall(a.kind,1-d/36);a.call=6+Math.abs(a.hx%7);nextSound.current=t+1.7;
      }
      const k=a.kind,c=fur[k],bird=k==='bird',hoof=k==='deer'||k==='zebra';
      const scale=k==='cat'?.39:k==='dog'?.68:k==='hyena'?.9:k==='zebra'?1.22:1;
      const sin=Math.sin(a.angle),cos=Math.cos(a.angle),beat=Math.sin(a.phase);
      const height=bird?10+Math.sin(a.hx)*4+Math.sin(t):Math.max(0,a.cooldown-1.85)*.7;
      function shape(x:number,y:number,z:number,w:number,h:number,l:number,tint:string,tilt=0,roll=0){
        if(count>=4096)return;
        part.position.set(a.x+scale*(x*cos+z*sin),height+y*scale,a.z+scale*(z*cos-x*sin));
        part.rotation.set(tilt,a.angle,roll,'YXZ');part.scale.set(w*scale,h*scale,l*scale);
        part.updateMatrix();mesh.setMatrixAt(count,part.matrix);mesh.setColorAt(count++,color.set(tint));
      }
      if(bird){
        shape(0,0,0,.095,.09,.26,c);
        for(const side of [-1,1])shape(side*.26,beat*.17,0,.34,.028,.115,c,0,side*beat*.75);
        continue;
      }
      const y=(hoof?1.03:.76)+.028*Math.abs(beat);
      shape(0,y,0,.298,.34,.77,c);
      shape(0,y-.145,0,.258,.22,.59,ivory);
      const head=y+(hoof?.53:.22);
      shape(0,y+(hoof?.26:.09),.55,.23,hoof?.48:.29,.29,c,.48);
      if(k==='lion')shape(0,head,.65,.42,.46,.35,'#7a421f');
      shape(0,head,.83,.236,.23,.255,c);
      shape(0,head-.065,1.03,.144,.115,hoof?.24:.156,ivory);
      shape(0,head-.035,hoof?1.24:1.17,.067,.047,.045,dark);
      if(k==='tiger'||k==='lion'||k==='cat'){
        for(const side of [-1,1]){
          shape(side*.09,head-.07,1.093,.081,.082,.067,'#f6e6cc');
          shape(side*.13,head+.072,1.018,.081,.019,.024,dark,0,side*.23);
          shape(side*.144,head+.197,.824,.037,.064,.035,'#754535');
          if(k==='tiger'){
            shape(side*.187,head-.035,.972,.032,.095,.025,dark,.19,side*.56);
            shape(side*.082,head+.164,.97,.026,.058,.026,dark,-.7,side*.29);
            shape(side*.14,head+.107,1.01,.046,.02,.019,ivory);
          }
        }
      }
      for(const side of [-1,1]){
        shape(side*.14,head+.19,.79,.065,.107,.055,c,0,-side*.38);
        shape(side*.126,head+.044,1.03,.025,.025,.025,dark);
        if(k==='deer'){
          shape(side*.2,head+.36,.75,.024,.23,.024,'#503324',-.45,-side*.32);
          shape(side*.22,head+.44,.8,.019,.1,.02,'#503324',.35);
        }
        for(const front of [-1,1]){
          const stride=beat*side*front;
          const z=front*.48;
          shape(side*.153,y-.17,z,.137,.268,.169,c,-stride*.37);
          shape(side*.16,(y-.23)*.5,z+stride*.113,.065,(y-.19)*.53,.074,c,-stride*.36);
          shape(side*.16,.066+.09*Math.max(0,stride),z+.04+stride*.21,.078,.063,.114,hoof?dark:c);
        }
        if(d<55&&(k==='zebra'||k==='tiger'||k==='hyena'))for(let i=-4;i<=4;i++){
          const z=i*.143;
          shape(side*.29*Math.sqrt(1-(z/.77)**2),y+.03,z,.027,k==='hyena'?.04:.207,.042,dark,i%2?.22:-.21);
        }
      }
      shape(.09*beat,y-.1,-.85,.046,.046,.38,c,k==='cat'?1:-.63);
      if(k==='lion')shape(.09*beat,y-.32,-1.14,.071,.072,.089,dark);
    }
    mesh.count=count;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0,count*16);
    mesh.instanceMatrix.needsUpdate=count>0;
    if(mesh.instanceColor){
      mesh.instanceColor.clearUpdateRanges();
      mesh.instanceColor.addUpdateRange(0,count*3);
    }
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=count>0;
  });
  return <instancedMesh ref={ref} args={[undefined,undefined,4096]} count={0} frustumCulled={false}>
    <sphereGeometry args={[1,9,7]}/><meshStandardMaterial roughness={.92}/>
  </instancedMesh>;
}
