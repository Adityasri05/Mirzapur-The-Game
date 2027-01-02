# Cloud Blender asset pipeline (Mirzapur)

This is a **development-time** workflow. Nobody playing or running the Vite
game needs Blender installed. Use a cloud/CI workstation with Blender >=4.3
instead of installing it on the player's or developer's laptop. The game
keeps its existing React Three Fiber/Three.js/Rapier architecture.

## Pilot: chai-counter assets

Original geometry in `build_chai_counter.py` creates a brass kettle (curved
spout, handle, lid, foot seam), steel milk pot, tray, three hollow kulhads,
tea, and enamel cup. No external environment or asset downloads.

From the repository root on a machine that already has Blender:

```sh
blender -b -t 4 --python tools/blender/build_chai_counter.py
blender -b -t 4 --python tools/blender/check_chai_counter.py
npx --yes --package=@gltf-transform/cli@4.5.1 gltf-transform validate public/assets/models/chai_counter.glb
npm ci
npm run lint
npm run build
```

- Editable authoring source: `art/blender/chai_counter.blend`.
- Runtime: `public/assets/models/chai_counter.glb`, one model loaded through
  the shared renderer-bound `useGameModel` cache.
- Units are meters; Blender uses Z up, exported glTF uses Y up.
- The origin matches the existing tea counter at `[0, 1.095, -0.45]`.
  The higher kettle sits over the existing stove. The initial stove,
  stall, tea stall mission interactions, seats, lights and colliders stay
  unchanged; existing countertop props remain the fallback if loading fails.
- Source Blender output and model are committed deliberately; Blender
  and any addon code, build dependencies or cache are NOT shipped.
- Actual cloud build: Blender 4.3.2; 10 meshes, 7,076 triangles, 203,608
  bytes. Clean re-import checked object counts, dimensions and triangle
  budget. Rendered a local inspection image. TypeScript lint and Vite
  build passed. Real GPU gameplay/appearance still needs a browser retest;
  this is a first pipeline integration, not a complete world art overhaul.

## Next asset batches (development)

1. Character authoring: inspect existing armature names and proportions;
   create original/authorized rigged variations; preserve animation contracts
   and root transform. Bake and verify walk/run/turn/jump/sit/recover loops,
   foot contacts and mount/dismount transitions. Do not change skeleton names
   casually. Use a separate source .blend file per asset.
2. Vehicles: build original body/cabin meshes with wheels, seats, pedal and
   steering anchors, separate pivots for moving parts and LODs. Validate
   against the game's existing Rapier collision/occupancy contract before
   replacing a live class. Retain old fallback while loading.
3. Architecture: develop a modular, meter-scaled North Indian facade kit,
   doors, shutter openings, balconies, shop counters, weathered materials
   and street props. Match existing road/frontage layout, not disconnected
   decorative buildings. Use low-detail meshes for distance/instances.
4. GLB optimization: measure raw geometry/materials/textures; use meshopt and
   appropriately encoded textures (KTX2 when supported) with the existing
   GLTFLoader decoders; preserve relevant node/bone/pivot names. Test exported
   assets in clean Blender re-import and Three.js at the actual gameplay
   camera. Compare frame time and memory before and after. Do not change every
   asset in one patch.
5. Use asset licenses and provenance notes for all third-party resources.
   Ship only original, permissioned or properly licensed work.

Blender official documentation: https://docs.blender.org/manual/en/latest/
glTF-Transform CLI source: https://github.com/donmccurdy/glTF-Transform
Optional reference-based Blender agent skill for a dedicated cloud worker:
https://github.com/majidmanzarpour/blender-game-skills (blender-image-to-3d).
It is not a production dependency. Blender's built-in bpy interface and the
reproducible scripts above suffice; no always-running Blender MCP server is
required.

## Cast acceptance for R10.5 and later

Start with the hero, adult female and male residents and an elder. Deliver
editable sources alongside original or licensed texture provenance and an
uncompressed GLB for clean reimport. Match the 55 named joints and parent
links in walker.glb. Preserve eye, jaw and finger bones. Target existing
triangle budgets of 28k for the hero, 9k for nearby civilians and 1.8k
for the crowd. Use these rigs for vendors, police, riders and passengers.
Compare clothing fit at shoulders, elbows and hips in seated and falling poses.

Run on a disposable cloud Blender process with an uncompressed candidate.

    blender -b --factory-startup --python-exit-code 1 --python tools/blender/check_cast.py -- candidate.glb

Plain Python runs the same header, parent and clip checks without Blender.
Run this again on compressed exports. Recheck the actual runtime with
check-cast.ts and CAST_QA=1 node check-first-session.mjs after integration.
The new Blender validation branch still requires cloud testing.
