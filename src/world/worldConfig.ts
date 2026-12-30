import type { DistrictDefinition, DistrictId } from '../types/game';

/**
 * Open-world streaming configuration:
 * 2.4 km circular world around the original 10 × 10 urban grid.
 * Tuned for 16 GB RAM + Intel integrated GPU desktop browsers.
 */
export const WORLD_CONFIG = {
  worldSize: 2400,
  worldHalf: 1200,
  playableHalf: 1196,
  chunkSize: 120,
  chunkMinIndex: -5,
  chunkMaxIndex: 4,
  gridCount: 10,
  totalChunks: 100,

  /** Active streaming rings in Chebyshev chunk distance */
  detailRadius: 1, // 3×3 chunks: full detail + active Rapier colliders
  midRadius: 3, // 7×7 outer ring: simplified meshes, zero colliders
  farRadius: 9, // full 10×10 city skyline visible across all 8 districts

  /** Spatial hash cell size (meters) */
  spatialCellSize: 24,
};

/**
 * Eight interconnected districts in the urban core and adjoining countryside.
 */
export const DISTRICTS: DistrictDefinition[] = [
  {
    id: 'main_chowk',
    name: 'Main Chowk & Bazaar',
    shortLabel: 'Main Chowk',
    description: 'Central crossroads, tea stall, local market shops, and busy chowk.',
    color: '#d9a441',
    bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 },
    anchor: { x: -4.5, y: 0, z: 12.2 },
  },
  {
    id: 'residential_mohalla',
    name: 'Old Residential Mohalla',
    shortLabel: 'Mohalla',
    description: 'Dense lanes, flat-roof houses, courtyards, and narrow alleys west of town.',
    color: '#c48f6b',
    bounds: { minX: -600, maxX: -120, minZ: -120, maxZ: 240 },
    anchor: { x: -240, y: 0, z: 60 },
  },
  {
    id: 'tripathi_estate',
    name: 'Tripathi Estate & Grounds',
    shortLabel: 'Tripathi Estate',
    description: 'Fortified haveli perimeter, orchards, and guarded estate roads northeast.',
    color: '#9c3a32',
    bounds: { minX: 120, maxX: 600, minZ: -480, maxZ: -120 },
    anchor: { x: 240, y: 0, z: -240 },
  },
  {
    id: 'admin_thana',
    name: 'Thana & Administrative District',
    shortLabel: 'Admin / Thana',
    description: 'District police headquarters, government offices, and patrol staging grounds.',
    color: '#3f6294',
    bounds: { minX: 120, maxX: 480, minZ: 120, maxZ: 480 },
    anchor: { x: 240, y: 0, z: 240 },
  },
  {
    id: 'industrial_yards',
    name: 'Warehouses & Industrial Yards',
    shortLabel: 'Industrial',
    description: 'Godowns, timber yards, loading docks, and steel depots along the east road.',
    color: '#7a756c',
    bounds: { minX: 120, maxX: 600, minZ: -120, maxZ: 120 },
    anchor: { x: 300, y: 0, z: 0 },
  },
  {
    id: 'highway_corridor',
    name: 'Purvanchal Highway & Dhabas',
    shortLabel: 'Highway',
    description: 'Connecting arterial highway lined with dhabas, petrol pumps, and garages.',
    color: '#52504c',
    bounds: { minX: -600, maxX: 600, minZ: 240, maxZ: 600 },
    anchor: { x: -180, y: 0, z: 360 },
  },
  {
    id: 'rural_farmland',
    name: 'Rural Villages & Farmland',
    shortLabel: 'Farmland',
    description: 'Mustard and wheat fields, brick kilns, village clusters, and dirt tracks.',
    color: '#6e8048',
    bounds: { minX: -600, maxX: 120, minZ: -600, maxZ: -120 },
    anchor: { x: -240, y: 0, z: -280 },
  },
  {
    id: 'riverfront_outskirts',
    name: 'Gang Yards & Riverfront Outskirts',
    shortLabel: 'Outskirts',
    description: 'Remote riverbank godowns, gravel tracks, and contested outskirts.',
    color: '#3c5d6b',
    bounds: { minX: 120, maxX: 600, minZ: -600, maxZ: -480 },
    anchor: { x: 340, y: 0, z: -530 },
  },
];

export const DISTRICT_MAP: Record<DistrictId, DistrictDefinition> = Object.fromEntries(
  DISTRICTS.map((d) => [d.id, d]),
) as Record<DistrictId, DistrictDefinition>;

export function clampChunkIndex(idx: number): number {
  return Math.max(WORLD_CONFIG.chunkMinIndex, Math.min(WORLD_CONFIG.chunkMaxIndex, idx));
}

export function worldToChunk(x: number, z: number): { cx: number; cz: number } {
  const cx = clampChunkIndex(Math.floor(x / WORLD_CONFIG.chunkSize));
  const cz = clampChunkIndex(Math.floor(z / WORLD_CONFIG.chunkSize));
  return { cx, cz };
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function getChunkBounds(cx: number, cz: number) {
  const minX = cx * WORLD_CONFIG.chunkSize;
  const minZ = cz * WORLD_CONFIG.chunkSize;
  return {
    minX,
    minZ,
    maxX: minX + WORLD_CONFIG.chunkSize,
    maxZ: minZ + WORLD_CONFIG.chunkSize,
    centerX: minX + WORLD_CONFIG.chunkSize * 0.5,
    centerZ: minZ + WORLD_CONFIG.chunkSize * 0.5,
  };
}

export function getDistrictAt(x: number, z: number): DistrictId {
  if(z<=-450 && Math.abs(x)>600)return 'riverfront_outskirts';
  // Check Main Chowk first so central core resolves cleanly
  for (let i = 0; i < DISTRICTS.length; i++) {
    const d = DISTRICTS[i];
    if (x >= d.bounds.minX && x < d.bounds.maxX && z >= d.bounds.minZ && z < d.bounds.maxZ) {
      return d.id;
    }
  }
  return 'rural_farmland';
}

export function isLegacyCoreChunk(cx: number, cz: number): boolean {
  // Existing handcrafted town core sits around x: [-40..60], z: [-40..36]
  return cx === 0 && cz === 0;
}

export function isUnderLegacyGround(cx: number, cz: number): boolean {
  // Only mark chunks fully enclosed inside TownWorld's 360m × 360m plane (-180..+180)
  const b = getChunkBounds(cx, cz);
  return b.minX >= -180 && b.maxX <= 180 && b.minZ >= -180 && b.maxZ <= 180;
}
