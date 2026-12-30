import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { WebGLRenderer } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export type GameModel = 'walker' | 'crowd' | 'elder' | 'hiker' | 'cruiser' | 'stool'
  | 'scooter' | 'auto' | 'sedan' | 'suv' | 'jeep' | 'pickup' | 'truck';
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

export function useGameModel(model: GameModel, enabled = true): GLTF | undefined {
  const renderer = useThree((state) => state.gl);
  const [result, setResult] = useState<{ model: GameModel; gltf: GLTF }>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void requestModel(renderer, model).load.then((gltf) => {
      if (active && gltf) setResult({ model, gltf });
    });
    return () => { active = false; };
  }, [enabled, model, renderer]);
  if (!enabled) return undefined;
  return renderers.get(renderer)?.assets.get(model)?.ready ??
    (result?.model === model ? result.gltf : undefined);
}
