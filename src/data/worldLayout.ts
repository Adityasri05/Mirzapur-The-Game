import type { BuildingCollider, Vec3 } from '../types/game';
import { worldSpatialGrid } from '../world/spatialHash';
import { WORLD_CONFIG } from '../world/worldConfig';

/**
 * Single source of truth for the central Mirzapur town core.
 * Shared by the 3D scene geometry, Rapier colliders, camera anti-clipping,
 * SpatialHashGrid, and the HUD radar minimap.
 */
export const WORLD_BOUNDS = {
  playableRadius: WORLD_CONFIG.playableHalf,
  coreRadius: 68,
  terrainSize: 360,
};

export const INITIAL_PLAYER_SPAWN: { pos: Vec3; yaw: number } = {
  pos: { x: -4.5, y: 0, z: 12.2 },
  yaw: 0.28, // facing north-west slightly toward the tea stall and road
};

export const INITIAL_BIKE_SPAWN: { pos: Vec3; yaw: number } = {
  pos: { x: 4.0, y: 0, z: 6.9 },
  yaw: -Math.PI * 0.5, // parked parallel to road facing east
};

export const ROAD_SEGMENTS = [
  // Main East-West Multi-Lane Town Road (matches ew_main_spine width 12.0)
  { id: 'main_road', x: 0, z: 0, width: 146, depth: 12.0 },
  // North-South Chowk Multi-Lane Cross Road (matches ns_chowk_artery width 10.8)
  { id: 'cross_road', x: 18, z: -2, width: 10.8, depth: 108 },
  // Driveway into Tripathi Haveli
  { id: 'haveli_drive', x: 42, z: -11.5, width: 7.4, depth: 14 },
  // Driveway apron into Police Station
  { id: 'police_drive', x: 38, z: 9.2, width: 9.0, depth: 9.6 },
];

export const PARKING_ZONES = [
  { id: 'tea_parking', label: 'Parking Bay', x: 5.5, z: 7.2, width: 12, depth: 4.2 },
  { id: 'market_parking', label: 'Market Stand', x: -12, z: -6.8, width: 14, depth: 3.2 },
];

export const LANDMARK_LOCATIONS = {
  teaStall: { x: -8.5, y: 0, z: 9.4, label: 'Tea Stall' },
  marketplace: { x: -5, y: 0, z: -12.5, label: 'Bazaar' },
  haveliGate: { x: 42, y: 0, z: -12.2, label: 'Tripathi Mansion' },
  haveliCenter: { x: 42, y: 0, z: -25.5, label: 'Tripathi Mansion' },
  policeStation: { x: 38, y: 0, z: 18, label: 'Thana' },
  residential: { x: -24, y: 0, z: 26, label: 'Old Quarters' },
  ghantaGhar: { x: 4.6, y: 0, z: 14.8, label: 'Ghanta Ghar' },
};

export const SHOP_SPECS = [
  {
    id: 'shop_kirana',
    x: -24,
    z: -13.5,
    width: 8.2,
    depth: 7.2,
    height: 5.6,
    wallColor: '#daa35b',
    awningColor: '#365a44',
    title: 'Gupta Kirana',
    subtitle: 'Provisions · Spices',
    signBg: '#1c3b2a',
    signText: '#f5e6c4',
    seed: 11,
  },
  {
    id: 'shop_textile',
    x: -14.8,
    z: -13.5,
    width: 8.2,
    depth: 7.2,
    height: 6.8,
    wallColor: '#bc7259',
    awningColor: '#7a2f2b',
    title: 'Rama Textiles',
    subtitle: 'Suitings · Tailors',
    signBg: '#5e1f1c',
    signText: '#f8e6c8',
    seed: 22,
  },
  {
    id: 'shop_auto',
    x: -5.6,
    z: -13.5,
    width: 8.2,
    depth: 7.2,
    height: 5.2,
    wallColor: '#609a9d',
    awningColor: '#4c5f6b',
    title: 'Verma Auto',
    subtitle: 'Tyre · Repairs',
    signBg: '#1f3647',
    signText: '#f1e4c6',
    seed: 33,
  },
  {
    id: 'shop_sweets',
    x: 3.6,
    z: -13.5,
    width: 8.2,
    depth: 7.2,
    height: 6.2,
    wallColor: '#edbf69',
    awningColor: '#a65429',
    title: 'Sharma Misthan',
    subtitle: 'Sweets · Namkeen',
    signBg: '#7a2e16',
    signText: '#ffe9b8',
    seed: 44,
  },
];

export const RESIDENTIAL_SPECS = [
  {
    id: 'house_sw1',
    x: -24,
    z: 22,
    width: 9.6,
    depth: 8.4,
    height: 7.4,
    wallColor: '#d9c6a3',
    trimColor: '#8d6442',
    rotationY: 0,
    seed: 61,
  },
  {
    id: 'house_sw2',
    x: -10,
    z: 25.5,
    width: 8.8,
    depth: 8.0,
    height: 6.2,
    wallColor: '#bcc5b8',
    trimColor: '#5b6959',
    rotationY: 0,
    seed: 62,
  },
  {
    id: 'house_sw3',
    x: 4.5,
    z: 24.5,
    width: 8.2,
    depth: 7.6,
    height: 8.1,
    wallColor: '#d4afa0',
    trimColor: '#7b493c',
    rotationY: 0,
    seed: 63,
  },
  {
    id: 'house_nw1',
    x: -24,
    z: -28,
    width: 10.2,
    depth: 8.6,
    height: 7.2,
    wallColor: '#cfd5d8',
    trimColor: '#53626d',
    rotationY: 0,
    seed: 64,
  },
  {
    id: 'house_nw2',
    x: -5,
    z: -29,
    width: 9.5,
    depth: 8.2,
    height: 6.4,
    wallColor: '#e0cfa9',
    trimColor: '#8e6c45',
    rotationY: 0,
    seed: 65,
  },
];

export const BUILDING_COLLIDERS: BuildingCollider[] = [
  // Marketplace shops
  ...SHOP_SPECS.map((s) => ({
    id: s.id,
    label: s.title,
    x: s.x,
    z: s.z,
    width: s.width,
    depth: s.depth,
    height: s.height,
    kind: 'shop' as const,
  })),

  // Residential houses
  ...RESIDENTIAL_SPECS.map((h) => ({
    id: h.id,
    label: 'Residence',
    x: h.x,
    z: h.z,
    width: h.width,
    depth: h.depth,
    height: h.height,
    kind: 'house' as const,
  })),

  // Tea stall counter & roof posts footprint
  {
    id: 'tea_stall_counter',
    label: 'Tea Stall',
    x: -8.5,
    z: 9.0,
    width: 4.8,
    depth: 2.2,
    height: 2.7,
    kind: 'tea_stall',
  },

  // Mirzapur Ghanta Ghar (Clock Tower) Chauraha plinth & sandstone tower
  {
    id: 'ghanta_ghar_tower',
    label: 'Ghanta Ghar Chauraha',
    x: 4.6,
    z: 14.8,
    width: 3.3,
    depth: 3.3,
    height: 11.6,
    kind: 'monument',
  },

  // Tripathi Mansion main building
  {
    id: 'tripathi_mansion_main',
    label: 'Tripathi Mansion',
    x: 42,
    z: -28.5,
    width: 20,
    depth: 11.5,
    height: 11.2,
    kind: 'mansion',
  },
  // Tripathi compound walls (with wide open South entrance gate x: 37.5..46.5)
  {
    id: 'haveli_wall_front_l',
    label: 'Mansion Wall',
    x: 31.7,
    z: -13.5,
    width: 11.4,
    depth: 1.0,
    height: 3.1,
    kind: 'mansion_wall',
  },
  {
    id: 'haveli_wall_front_r',
    label: 'Mansion Wall',
    x: 52.3,
    z: -13.5,
    width: 11.4,
    depth: 1.0,
    height: 3.1,
    kind: 'mansion_wall',
  },
  {
    id: 'haveli_wall_left',
    label: 'Mansion Wall',
    x: 26.5,
    z: -25.0,
    width: 1.0,
    depth: 23.0,
    height: 3.1,
    kind: 'mansion_wall',
  },
  {
    id: 'haveli_wall_right',
    label: 'Mansion Wall',
    x: 57.5,
    z: -25.0,
    width: 1.0,
    depth: 23.0,
    height: 3.1,
    kind: 'mansion_wall',
  },
  {
    id: 'haveli_wall_back',
    label: 'Mansion Wall',
    x: 42,
    z: -36.5,
    width: 31.0,
    depth: 1.0,
    height: 3.1,
    kind: 'mansion_wall',
  },

  // Police Station (Thana) main building
  {
    id: 'police_station_main',
    label: 'Police Station',
    x: 38,
    z: 22.8,
    width: 16.5,
    depth: 8.6,
    height: 6.0,
    kind: 'police',
  },
  // Police compound walls (open north gate x: 33.5..42.5)
  {
    id: 'police_wall_front_l',
    label: 'Thana Wall',
    x: 29.7,
    z: 11.8,
    width: 7.4,
    depth: 0.9,
    height: 2.0,
    kind: 'police_wall',
  },
  {
    id: 'police_wall_front_r',
    label: 'Thana Wall',
    x: 46.3,
    z: 11.8,
    width: 7.4,
    depth: 0.9,
    height: 2.0,
    kind: 'police_wall',
  },
  {
    id: 'police_wall_left',
    label: 'Thana Wall',
    x: 26.5,
    z: 20.4,
    width: 0.9,
    depth: 17.5,
    height: 2.0,
    kind: 'police_wall',
  },
  {
    id: 'police_wall_right',
    label: 'Thana Wall',
    x: 49.5,
    z: 20.4,
    width: 0.9,
    depth: 17.5,
    height: 2.0,
    kind: 'police_wall',
  },
];

export const STREET_LAMP_POSITIONS: Vec3[] = [
  { x: -28, y: 0, z: -6.8 },
  { x: -12, y: 0, z: -6.8 },
  { x: 6, y: 0, z: -6.8 },
  { x: 25, y: 0, z: -6.8 },
  { x: 42, y: 0, z: -6.8 },
  { x: -22, y: 0, z: 6.8 },
  { x: -2, y: 0, z: 6.8 },
  { x: 11.4, y: 0, z: 16 },
  { x: 11.4, y: 0, z: -18 },
];

export const ELECTRICITY_POLES: Vec3[] = [
  { x: -34, y: 0, z: -7.8 },
  { x: -18, y: 0, z: -7.8 },
  { x: -2, y: 0, z: -7.8 },
  { x: 11.2, y: 0, z: -7.8 },
  { x: 25.5, y: 0, z: -7.8 },
  { x: 48, y: 0, z: -7.8 },
  { x: 60, y: 0, z: -7.8 },
  { x: -32, y: 0, z: 12.6 },
  { x: -17, y: 0, z: 12.6 },
  { x: 11.0, y: 0, z: 12.6 },
];

export const PARKED_PROP_BIKES: Array<{ x: number; z: number; yaw: number; color: string }> = [
  { x: -12.6, z: -7.1, yaw: 0.4, color: '#2b3847' },
  { x: -10.8, z: -7.2, yaw: 0.25, color: '#8f2e24' },
  { x: 10.6, z: 7.4, yaw: -1.45, color: '#2d3b32' },
];

export function groundHeightAt(_x: number, _z: number): number {
  return 0;
}

// Pre-seed spatial hash grid with all handcrafted town-core colliders
worldSpatialGrid.bulkInsert(BUILDING_COLLIDERS);

export function isPointInsideBuilding(x: number, z: number, margin = 0.6): boolean {
  return worldSpatialGrid.queryPoint(x, z, margin);
}

/**
 * Fast ray-vs-AABB intersection backed by SpatialHashGrid for camera anti-clipping.
 * Returns closest fraction t in [0, 1] along segment start -> end.
 */
export function cameraObstacleDistance(
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  margin = 0.45,
): number {
  return worldSpatialGrid.raycastSegment(startX, startY, startZ, endX, endY, endZ, margin);
}
