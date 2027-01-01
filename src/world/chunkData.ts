import {neighbours} from '../data/neighbours';
import {shopFor} from './shopfronts';
import { venueById } from './venues';
import { INITIAL_FLEET_VEHICLES, VEHICLE_SPECS } from '../data/vehicles';
import type {
  BuildingCollider,
  ChunkRoadStrip,
  ChunkStructureDef,
  ChunkTreeDef,
  DistrictId,
  WorldChunkData,
} from '../types/game';
import {
  WORLD_CONFIG,
  chunkKey,
  getChunkBounds,
  getDistrictAt,
  isLegacyCoreChunk,
  isUnderLegacyGround,
} from './worldConfig';
import {
  ROAD_LINES,
  ROAD_JUNCTIONS,
  ROAD_SIGNS,
  WATER_BODIES,
  getRoadStripsForChunk,
  isPointInWater,
  isPointOnRoad,
} from './roadNetwork';
import {
  getFieldPatchesForChunk,
  getLandmarksForChunk,
} from './districtBlueprints';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashChunkSeed(cx: number, cz: number): number {
  return ((cx + 100) * 73856093) ^ ((cz + 100) * 19349663) ^ 0x51a7;
}

const DISTRICT_PALETTES: Record<
  DistrictId,
  { walls: string[]; trim: string; kind: ChunkStructureDef['kind']; maxStructures: number; treeCount: number }
> = {
  main_chowk: {
    walls: ['#d7b887', '#cfa792', '#e2c997'],
    trim: '#7a2f2b',
    kind: 'shop',
    maxStructures: 3,
    treeCount: 4,
  },
  residential_mohalla: {
    walls: ['#d9c6a3', '#bcc5b8', '#d4afa0', '#cfd5d8', '#e0cfa9'],
    trim: '#6d5746',
    kind: 'house',
    maxStructures: 5,
    treeCount: 5,
  },
  tripathi_estate: {
    walls: ['#e2d2b5', '#d6c19f'],
    trim: '#8a392d',
    kind: 'shed',
    maxStructures: 2,
    treeCount: 8,
  },
  admin_thana: {
    walls: ['#e3c98d', '#d8cfbe', '#c7cfd6'],
    trim: '#9e3d32',
    kind: 'house',
    maxStructures: 3,
    treeCount: 5,
  },
  industrial_yards: {
    walls: ['#8f969c', '#7c8389', '#9ea3a8'],
    trim: '#3f444a',
    kind: 'warehouse',
    maxStructures: 3,
    treeCount: 3,
  },
  highway_corridor: {
    walls: ['#c8ccd0', '#9aa2a8', '#b8c0b8'],
    trim: '#7c3f2c',
    kind: 'dhaba',
    maxStructures: 2,
    treeCount: 6,
  },
  rural_farmland: {
    walls: ['#c6cbc4', '#b4bab2', '#a8b5a4'],
    trim: '#4f5c48',
    kind: 'shed',
    maxStructures: 2,
    treeCount: 10,
  },
  riverfront_outskirts: {
    walls: ['#8d9294', '#757b7f'],
    trim: '#3e4448',
    kind: 'warehouse',
    maxStructures: 2,
    treeCount: 7,
  },
};

const chunkCache = new Map<string, WorldChunkData>();

/**
 * Deterministic Milestone 2 chunk builder pulling from the shared road network,
 * handcrafted district landmarks, water bodies, farmland plots, and filler architecture.
 */
export function buildChunkData(cx: number, cz: number): WorldChunkData {
  const key = chunkKey(cx, cz);
  const cached = chunkCache.get(key);
  if (cached) return cached;

  const bounds = getChunkBounds(cx, cz);
  const districtId = getDistrictAt(bounds.centerX, bounds.centerZ);
  const isCore = isLegacyCoreChunk(cx, cz);
  const underLegacyGround = isUnderLegacyGround(cx, cz);

  const structures: ChunkStructureDef[] = [];
  const colliders: BuildingCollider[] = [];
  const trees: ChunkTreeDef[] = [];
  const props: Array<{ id: string; kind: string; x: number; z: number; rotY?: number; color?: string }> = [];

  // Shared road strips clipped cleanly to this chunk (zero overlap with TownWorld core roads)
  const roads: ChunkRoadStrip[] = getRoadStripsForChunk(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ).map((s) => ({
        x: s.x,
        z: s.z,
        width: s.width,
        depth: s.depth,
        orientation: s.orientation,
        tier: s.tier,
        isBridge: s.isBridge,
        hasMedian: s.hasMedian,
      }));

  // Junctions & directional signs anchored inside this chunk
  const junctions = isCore
    ? []
    : ROAD_JUNCTIONS.filter(
        (j) =>
          j.x >= bounds.minX &&
          j.x < bounds.maxX &&
          j.z >= bounds.minZ &&
          j.z < bounds.maxZ,
      ).map((j) => ({
        id: j.id,
        x: j.x,
        z: j.z,
        sizeX: j.sizeX,
        sizeZ: j.sizeZ,
        hasSignal: j.hasSignal,
      }));

  const signs = isCore
    ? []
    : ROAD_SIGNS.filter(
        (s) =>
          s.x >= bounds.minX &&
          s.x < bounds.maxX &&
          s.z >= bounds.minZ &&
          s.z < bounds.maxZ,
      );

  // Clipped water bodies overlapping this chunk
  const water = WATER_BODIES.map((w) => {
    const wMinX = w.x - w.width * 0.5;
    const wMaxX = w.x + w.width * 0.5;
    const wMinZ = w.z - w.depth * 0.5;
    const wMaxZ = w.z + w.depth * 0.5;
    const x0 = Math.max(bounds.minX, wMinX);
    const x1 = Math.min(bounds.maxX, wMaxX);
    const z0 = Math.max(bounds.minZ, wMinZ);
    const z1 = Math.min(bounds.maxZ, wMaxZ);
    if (x1 - x0 <= 0.5 || z1 - z0 <= 0.5) return null;
    return {
      id: `${w.id}_${key}`,
      x: (x0 + x1) * 0.5,
      z: (z0 + z1) * 0.5,
      width: x1 - x0 + 0.4,
      depth: z1 - z0 + 0.4,
      kind: w.kind,
    };
  }).filter((v): v is NonNullable<typeof v> => v !== null);

  // Farmland patches anchored inside this chunk
  const fields = getFieldPatchesForChunk(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ).map(
    (f) => ({
      id: f.id,
      x: f.x,
      z: f.z,
      width: f.width,
      depth: f.depth,
      color: f.color,
      stripeColor: f.stripeColor,
    }),
  );

  if (!isCore) {
    // 1. Place handcrafted district landmarks first
    const landmarks = getLandmarksForChunk(cx, cz);
    for (const lm of landmarks) {
      structures.push({
        ...lm.structure,
        hasDoorBeacon: !!lm.doorLocalOffset,
        doorOffset: lm.doorLocalOffset,
      });
      const category = venueById.get(lm.id)?.category;
      if (category === 'parking') continue;
      if (category === 'fuel' || category === 'park') {
        for (const side of [-1,1]) {
          const b = lm.collider;
          if (category === 'fuel') colliders.push({...b,id:b.id+'_'+side,x:b.x+side*3,width:1.1,depth:.7,height:2,chunkKey:key});
          for (const end of [-1,1]) colliders.push({...b,id:b.id+'_'+side+'_'+end,
            x:b.x+side*(category==='park'?10:b.width*.36),z:b.z+end*(category==='park'?2:b.depth*.34),
            width:category==='park'?.12:.45,depth:category==='park'?.12:.45,height:category==='park'?2.4:b.height,chunkKey:key});
        }
      } else colliders.push({...lm.collider, chunkKey:key});
      if (lm.extraProps) {
        for (const p of lm.extraProps) {
          props.push(p);
        }
      }
    }

    const rand = mulberry32(hashChunkSeed(cx, cz));
    const palette = DISTRICT_PALETTES[districtId];
    const isNearLegacyTown = (x: number, z: number) => Math.abs(x) < 88 && Math.abs(z) < 84;
    const isOnField = (x: number, z: number) =>
      fields.some(
        (f) =>
          Math.abs(x - f.x) < f.width * 0.5 + 4 && Math.abs(z - f.z) < f.depth * 0.5 + 4,
      );

    // Add electricity poles cleanly along sidewalk edge of arterial east-west spine outside town core
    if (cz === 0 && bounds.centerX !== 0) {
      for (const px of [bounds.minX + 24, bounds.minX + 60, bounds.minX + 96]) {
        if (Math.abs(px) < 78) continue;
        if (isPointOnRoad(px, -8.4, 1.2)) continue;
        props.push({ id: `ep_${cx}_${px}`, kind: 'electric_pole', x: px, z: -8.4 });
      }
    }

    // Add deterministic neighborhood green grass & fertile soil lawns so no chunk looks barren
    if (cz === -5 && fields.length === 0) {
      // Lush manicured Ganga riverfront embankment strip south of Ghat Road (-507..-480)
      const lx = bounds.centerX;
      const lz = -492;
      if (!isPointInWater(lx, lz, 2)) {
        fields.push({
          id: `riv_lawn_${key}`,
          x: lx,
          z: lz,
          width: WORLD_CONFIG.chunkSize - 24,
          depth: 18,
          color: '#4c793a',
          stripeColor: '#3c622d',
        });
      }
    } else if (fields.length === 0) {
      const lawnCount = districtId === 'industrial_yards' ? 1 : 2;
      let lawnAttempts = 0;
      while (fields.length < lawnCount && lawnAttempts < 14) {
        lawnAttempts++;
        const lw = 28 + rand() * 24;
        const ld = 22 + rand() * 20;
        const lx = bounds.minX + 18 + rand() * (WORLD_CONFIG.chunkSize - 36);
        const lz = bounds.minZ + 18 + rand() * (WORLD_CONFIG.chunkSize - 36);
        if (isNearLegacyTown(lx, lz)) continue;
        if (isPointOnRoad(lx, lz, Math.max(lw, ld) * 0.5 + 3.2)) continue;
        if (isPointInWater(lx, lz, Math.max(lw, ld) * 0.5 + 4)) continue;
        const isSoilBed = rand() > 0.72;
        fields.push({
          id: `lawn_${key}_${fields.length}`,
          x: lx,
          z: lz,
          width: lw,
          depth: ld,
          color: isSoilBed ? '#4e633a' : '#4e7b3c',
          stripeColor: isSoilBed ? '#56473a' : '#3d642e',
        });
      }
    }

    // 2. Place contextual filler structures clear of landmarks, roads, water, fields & legacy town
    const frontages = ROAD_LINES.filter(r => r.orientation === 'ew' && r.tier === 'lane' &&
      r.coord > bounds.minZ + 13 && r.coord < bounds.maxZ + 2 &&
      r.from < bounds.maxX - 12 && r.to > bounds.minX + 12);
    let attempts = 0;
    const rowBonus = frontages.length && (palette.kind === "house" || palette.kind === "shop") ? 6 : 0;
    const targetCount = Math.max(0, palette.maxStructures + rowBonus - landmarks.length);
    const urban=palette.kind==='house'||palette.kind==='shop';
    const extra=!frontages.length?0:urban?5:palette.kind==='shed'||palette.kind==='dhaba'?3:0;
    while (structures.length < landmarks.length + targetCount + extra && attempts < (extra?190:68)) {
      const infill=extra>0&&(attempts>=68||structures.length>=landmarks.length+targetCount);
      attempts++;
      const w =
        palette.kind === 'warehouse'
          ? 14 + rand() * 10
          : palette.kind === 'dhaba'
            ? 9.5 + rand() * 4.5
            : palette.kind === 'house'
              ? 8.5 + rand() * 4.5
              : 7.5 + rand() * 4.5;
      const d =
        palette.kind === 'warehouse'
          ? 9.5 + rand() * 5.5
          : 7 + rand() * 3.8;
      const h =
        palette.kind === 'warehouse'
          ? 5.6 + rand() * 2.4
          : palette.kind === 'house'
            ? 5.4 + rand() * 3.6
            : palette.kind === 'dhaba'
              ? 3.8 + rand() * 1.4
              : 3.6 + rand() * 2.2;

      const x = bounds.minX + (infill?9:18) + rand() * (WORLD_CONFIG.chunkSize - (infill?18:36));
      const lane = frontages.length ? frontages[attempts % frontages.length] : undefined;
      const facesNorth = !!lane && Math.floor(attempts / frontages.length) % 2 === 1;
      const z = lane ? lane.coord + (facesNorth ? 1 : -1) * (lane.width / 2 + d / 2 + 2.6 + rand() * 1.6)
        : bounds.minZ + 18 + rand() * (WORLD_CONFIG.chunkSize - 36);
      if (lane && (x < lane.from || x > lane.to || z + d / 2 > bounds.maxZ - 1 || z - d / 2 < bounds.minZ + 1)) continue;

      if (isNearLegacyTown(x, z) && z > -60) continue;
      if (ROAD_LINES.some(r => {
        const ew = r.orientation === 'ew';
        const along = ew ? x : z, half = (ew ? w : d) / 2;
        return along + half + 2 > r.from && along - half - 2 < r.to &&
          Math.abs((ew ? z : x) - r.coord) < r.width / 2 + (ew ? d : w) / 2 + (r.tier === 'lane' ? 2.4 : 6);
      })) continue;
      if (isPointInWater(x, z, Math.max(w, d) * 0.6 + 6)) continue;
      if (isOnField(x, z)) continue;

      // Reserve enough room to mount or exit even when a vehicle is parked diagonally.
      if (INITIAL_FLEET_VEHICLES.some(v => {
        const margin = VEHICLE_SPECS[v.category].length / 2 + 1;
        return Math.abs(x - v.position.x) < w/2 + margin && Math.abs(z - v.position.z) < d/2 + margin;
      })) continue;
      const overlaps = structures.some(
        (s) =>
          Math.abs(x - s.x) < (w + s.width) * 0.5 + 2.2 &&
          Math.abs(z - s.z) < (d + s.depth) * 0.5 + 8,
      );
      if (overlaps) continue;

      const id = `chk_${cx}_${cz}_b_${structures.length}`;
      const kind=infill?(structures.length%3===0?'house':'shop'):palette.kind;
      const label = kind==='shop'?shopFor(id)[1]:kind==='house'?'Residence':
        palette.kind === 'warehouse'
          ? 'Godown'
          : palette.kind === 'dhaba'
            ? 'Roadside Stall'
            : palette.kind === 'house'
              ? 'Residence'
              : palette.kind === 'shop'
                ? 'Market Shop'
                : 'Village House';

      structures.push({
        facesNorth,
        id,
        label,
        x,
        z,
        width: w,
        depth: d,
        height: h,
        color: palette.walls[Math.floor(rand() * palette.walls.length)],
        trimColor: palette.trim,
        kind,
      });

      colliders.push({
        id,
        label,
        x,
        z,
        width: w,
        depth: d,
        height: h,
        chunkKey: key,
        kind: kind === 'haveli' ? 'mansion' : kind === 'garage' ? 'warehouse' : kind,
      });
    }

    // Add contextual parked autos/carts beside filler structures in mohalla & chowk
    if ((districtId === 'residential_mohalla' || districtId === 'main_chowk') && structures.length > 0) {
      const s0 = structures[0];
      const cxp = s0.x;
      const czp = s0.z + (s0.facesNorth ? -1 : 1) * (s0.depth * 0.5 + 2.6);
      if (!isPointOnRoad(cxp, czp, 2.5) && !isNearLegacyTown(cxp, czp)) {
        props.push({
          id: `prop_cart_${key}`,
          kind: districtId === 'main_chowk' ? 'street_cart' : 'auto_rickshaw',
          x: cxp,
          z: czp,
          rotY: rand() * Math.PI,
        });
      }
    }

    // 3. Deterministic neem/peepal trees clear of roads, water, fields & structures
    let treeAttempts = 0;
    while (trees.length < palette.treeCount && treeAttempts < 32) {
      treeAttempts++;
      const x = bounds.minX + 10 + rand() * (WORLD_CONFIG.chunkSize - 20);
      const z = bounds.minZ + 10 + rand() * (WORLD_CONFIG.chunkSize - 20);
      if (isNearLegacyTown(x, z)) continue;
      if (x>561 && z< -470 && z> -533) continue;
      if (isPointOnRoad(x, z, 8.2)) continue;
      if (isPointInWater(x, z, 4)) continue;
      const hitsStruct = structures.some(
        (s) => Math.abs(x - s.x) < s.width * 0.5 + 4.5 && Math.abs(z - s.z) < s.depth * 0.5 + 4.5,
      );
      if (hitsStruct) continue;
      trees.push({ x, z, scale: 0.85 + rand() * 0.65 });
    }
  }

  // Surveyed plots remain independent of the seeded neighbourhood layout.
  for(const [x,z,levels,label,color] of [
    [-334,22,9,'Neem Heights','#dbc6a2'],
    [66,302,11,'Vindhya Residency','#dfdfd8'],
    [158,258,10,'Civil Lines Tower','#d4b6a0'],
    [322,-222,8,'Shanti Apartments','#c3d0cb'],
  ] as const){
    if(Math.floor(x/120)!==cx||Math.floor(z/120)!==cz)continue;
    const footprint={id:'tower_'+cx+'_'+cz,label,x,z,width:18,depth:16,height:levels*3.3+4};
    structures.push({...footprint,color,trimColor:'#3e515b',kind:'house'});
    colliders.push({...footprint,chunkKey:key,kind:'house'});
  }

  for(const [x,z,,name,,,,color] of neighbours){
    if(Math.floor(x/120)!==cx||Math.floor(z/120)!==cz)continue;
    const home={id:'courtyard_'+name,label:name+' House',x,z,width:10,depth:9,height:x%3===0?7.3:4.3};
    structures.push({...home,kind:'house',color:'#eadcc2',trimColor:color});
    colliders.push({...home,kind:'house',chunkKey:key});
  }
  const data: WorldChunkData = {
    key,
    cx,
    cz,
    centerX: bounds.centerX,
    centerZ: bounds.centerZ,
    districtId,
    isCoreChunk: isCore,
    underLegacyGround,
    colliders,
    structures,
    trees,
    roads,
    junctions,
    signs,
    water,
    fields,
    props,
  };

  chunkCache.set(key, data);
  return data;
}

export function clearChunkDataCache(): void {
  chunkCache.clear();
}
