# Mirzapur – Interactive Season 1

An open-world browser game built with React, Three.js, Rapier and TypeScript.

## Play the included build

Install Node.js 22.12 or newer. On Windows, double-click **Play Mirzapur.cmd**. On other systems run `node play-preview.mjs` and open http://127.0.0.1:4175/. Keep the server running while playing.

## Continue development

Clone the repository, open its root in your editor and run these commands.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The local game runs without an API key. Use `npm run lint` for type checking and `npm run build` to refresh the included dist folder. Restart the preview after rebuilding. Commit the refreshed build alongside source changes.

## Current checkpoint

The latest playtest includes motorcycle camera smoothing, road wear, taller bazaar shops, warmer lighting, clothing variations, six new market pedestrians and incoming traffic near the player. Start a new game and choose Start Mission to visit Main Chowk. Use WASD to move, F to mount the cruiser, Space to brake and V to change view.

- Traffic logic lives in `src/systems/trafficAi.ts` and rendering in `src/components/actors/TrafficSystem.tsx`.
- Residents and clothing live in `src/data/npcPopulation.ts` and `src/components/actors/CharacterMesh.tsx`.
- Vehicle handling lives in `src/components/actors/VehicleFleetSystem.tsx`.
- World geometry and materials live in `src/components/world`, `src/data/worldLayout.ts` and `src/systems/textures.ts`.
- See [project notes](PROJECT_STATUS.md) for controls and asset credits.

Chrome playtesting covered walking, mounting the cruiser and braking near traffic. Performance was sluggish during testing. Profile busy junctions before raising traffic or crowd limits further. Browser saves are local to the browser profile and site origin.
