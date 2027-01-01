import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { WebGLRenderer } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export type GameModel = 'walker' | 'crowd' | 'elder' | 'hiker' | 'cruiser' | 'stool'
  | 'scooter' | 'auto' | 'sedan' | 'suv' | 'jeep' | 'pickup' | 'truck' | 'chai_counter';
type Asset = { ready?: GLTF; load: Promise<GLTF | undefined> };
const renderers = new WeakMap<WebGLRenderer, { loader: GLTFLoader; assets: Map<GameModel, Asset> }>();
const assetRoot = `${import.meta.env.BASE_URL}assets/`;

function requestModel(renderer: WebGLRenderer, model: GameModel): Asset {
  let session = renderers.get(renderer);
  if (!session) {
    const textures = new KTX2Loader().setWorkerLimit(2);
    textures.detectSupport(renderer);
    const loader = new GLTFLoader().setKTX2Loader(textures).setMeshoptDecoder(MeshoptDecoder);
    session = { loader, assets: new Map() };
    renderers.set(renderer, session);
    renderer.domElement.addEventListener('webglcontextlost', () => {
      textures.dispose();
      renderers.delete(renderer);
    }, { once: true });
  }
  const cached = session.assets.get(model);
  if (cached) return cached;
  const entry: Asset = {
    load: session.loader.loadAsync(`${assetRoot}models/${model}.glb`).then(
      (gltf) => (entry.ready = gltf),
      (error: unknown) => {
        console.warn(`[Mirzapur] Could not load model ${model}.`, error);
        return undefined;
      },
    ),
  };
  session.assets.set(model, entry);
  return entry;
}

// Start decoding the opening cast while the title scene is being prepared.
// Requests share the same renderer-bound loader as the actor components.
export function primeChowk(renderer: WebGLRenderer) {
  for(const model of ['crowd','walker','elder','hiker','cruiser','scooter','auto'] as const){
    requestModel(renderer,model);
  }
}

// A single crowd file can resolve dozens of character subscriptions at once.
// Stagger replacement of live fallback rigs without changing simulation timing.
const upgrades=new Set<()=>void>();
let scheduled=false;
function flushUpgrades(){
  let count=0;
  for(const apply of upgrades){
    upgrades.delete(apply);
    apply();
    if(++count===3)break;
  }
  scheduled=upgrades.size>0;
  if(scheduled)requestAnimationFrame(flushUpgrades);
}

export function useGameModel(model: GameModel, enabled = true): GLTF | undefined {
  const renderer = useThree((state) => state.gl);
  const [result,setResult]=useState<{model:GameModel;renderer:WebGLRenderer;gltf:GLTF}|undefined>(()=>{
    const ready=enabled&&renderers.get(renderer)?.assets.get(model)?.ready;
    return ready?{model,renderer,gltf:ready}:undefined;
  });
  useEffect(()=>{
    if(!enabled||result?.model===model&&result.renderer===renderer)return;
    const entry=requestModel(renderer,model);
    let active=true;
    const apply=()=>{
      if(active&&entry.ready)setResult({model,renderer,gltf:entry.ready});
    };
    if(entry.ready)apply();
    else void entry.load.then(gltf=>{
      if(!active||!gltf)return;
      if(model==='walker')return apply();
      upgrades.add(apply);
      if(!scheduled){
        scheduled=true;
        requestAnimationFrame(flushUpgrades);
      }
    });
    return ()=>{active=false;upgrades.delete(apply)};
  },[enabled,model,renderer,result]);
  if(!enabled)return undefined;
  // A recycled traffic slot may switch to an already cached model. Avoid
  // constructing a temporary procedural rig for that single render.
  if(result?.model===model&&result.renderer===renderer)return result.gltf;
  return result?renderers.get(renderer)?.assets.get(model)?.ready:undefined;
}
