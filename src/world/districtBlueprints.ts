import { venues } from '../world/venues';
import type {
  BuildingCollider,
  ChunkStructureDef,
  DistrictId,
  Vec3,
} from '../types/game';

export interface FieldPatchDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  color: string;
  stripeColor: string;
  kind: 'mustard' | 'wheat' | 'orchard' | 'grass';
}

export interface LandmarkPropDef {
  id: string;
  kind:
    | 'chimney'
    | 'water_tower'
    | 'truck'
    | 'police_jeep'
    | 'black_suv'
    | 'auto_rickshaw'
    | 'boat'
    | 'jetty'
    | 'brick_kiln'
    | 'ghat_steps'
    | 'watch_tower'
    | 'handpump'
    | 'street_cart'
    | 'electric_pole';
  x: number;
  z: number;
  rotY?: number;
  color?: string;
}

export interface HandcraftedLandmark {
  id: string;
  districtId: DistrictId;
  chunkCx: number;
  chunkCz: number;
  structure: ChunkStructureDef;
  collider: BuildingCollider;
  /** Optional portal beacon shown right in front of enterable buildings */
  doorLocalOffset?: Vec3;
  extraProps?: LandmarkPropDef[];
}

/**
 * Handcrafted landmark architecture placed across all outer districts.
 * Each landmark lives in its exact chunk cell so it streams in/out cleanly with LOD.
 */
export const DISTRICT_LANDMARKS: HandcraftedLandmark[] = [
  ...venues.map(v=>v.landmark),
  // === DISTRICT 3: TRIPATHI ESTATE (x: 240, z: -240) ===
  {
    id: 'lm_estate_haveli',
    districtId: 'tripathi_estate',
    chunkCx: 2,
    chunkCz: -2,
    structure: {
      id: 'lm_estate_haveli',
      label: 'Tripathi Estate Haveli',
      x: 240,
      z: -240,
      width: 24,
      depth: 13.5,
      height: 11.4,
      color: '#e5d4b6',
      trimColor: '#8a392d',
      kind: 'haveli',
    },
    collider: {
      id: 'lm_estate_haveli',
      label: 'Tripathi Estate Haveli',
      x: 240,
      z: -240,
      width: 24,
      depth: 13.5,
      height: 11.4,
      kind: 'mansion',
    },
    doorLocalOffset: { x: 0, y: 0, z: 7.4 },
    extraProps: [
      { id: 'est_suv1', kind: 'black_suv', x: 256, z: -227, rotY: 0.25 },
      { id: 'est_suv2', kind: 'black_suv', x: 224, z: -227, rotY: -0.15 },
    ],
  },
  // Estate compound side walls
  {
    id: 'lm_estate_wall_n',
    districtId: 'tripathi_estate',
    chunkCx: 2,
    chunkCz: -3,
    structure: {
      id: 'lm_estate_wall_n',
      label: 'Estate Wall',
      x: 240,
      z: -258,
      width: 50,
      depth: 1.2,
      height: 3.2,
      color: '#d8c5a3',
      trimColor: '#8a392d',
      kind: 'shed',
    },
    collider: {
      id: 'lm_estate_wall_n',
      label: 'Estate Wall',
      x: 240,
      z: -258,
      width: 50,
      depth: 1.2,
      height: 3.2,
      kind: 'mansion_wall',
    },
  },
  {
    id: 'lm_estate_wall_w',
    districtId: 'tripathi_estate',
    chunkCx: 1,
    chunkCz: -2,
    structure: {
      id: 'lm_estate_wall_w',
      label: 'Estate West Gatehouse',
      x: 215,
      z: -232,
      width: 4.4,
      depth: 4.4,
      height: 4.4,
      color: '#e0cfa9',
      trimColor: '#8a392d',
      kind: 'shed',
    },
    collider: {
      id: 'lm_estate_wall_w',
      label: 'Estate West Gatehouse',
      x: 215,
      z: -232,
      width: 4.4,
      depth: 4.4,
      height: 4.4,
      kind: 'mansion_wall',
    },
  },

  // === DISTRICT 4: POLICE DISTRICT / ADMIN HQ (x: 240, z: 238) ===
  {
    id: 'lm_admin_hq',
    districtId: 'admin_thana',
    chunkCx: 2,
    chunkCz: 1,
    structure: {
      id: 'lm_admin_hq',
      label: 'District Police HQ',
      x: 240,
      z: 236,
      width: 22,
      depth: 10.5,
      height: 7.4,
      color: '#e3c98d',
      trimColor: '#9e3d32',
      kind: 'police',
    },
    collider: {
      id: 'lm_admin_hq',
      label: 'District Police HQ',
      x: 240,
      z: 236,
      width: 22,
      depth: 10.5,
      height: 7.4,
      kind: 'police',
    },
    doorLocalOffset: { x: 0, y: 0, z: -5.8 },
    extraProps: [
      { id: 'adm_jp1', kind: 'police_jeep', x: 228, z: 223, rotY: 0.2 },
      { id: 'adm_jp2', kind: 'police_jeep', x: 252, z: 223, rotY: -0.25 },
    ],
  },
  {
    id: 'lm_admin_annex',
    districtId: 'admin_thana',
    chunkCx: 1,
    chunkCz: 1,
    structure: {
      id: 'lm_admin_annex',
      label: 'Tehsil Office',
      x: 196,
      z: 234,
      width: 15,
      depth: 9.5,
      height: 6.2,
      color: '#d9ceb9',
      trimColor: '#5c6670',
      kind: 'police',
    },
    collider: {
      id: 'lm_admin_annex',
      label: 'Tehsil Office',
      x: 196,
      z: 234,
      width: 15,
      depth: 9.5,
      height: 6.2,
      kind: 'police',
    },
  },

  // === DISTRICT 5: INDUSTRIAL DISTRICT (x: 342, z: -36) ===
  {
    id: 'lm_ind_godown',
    districtId: 'industrial_yards',
    chunkCx: 2,
    chunkCz: -1,
    structure: {
      id: 'lm_ind_godown',
      label: 'East Godown #4',
      x: 342,
      z: -36,
      width: 26,
      depth: 14.5,
      height: 7.6,
      color: '#8f9498',
      trimColor: '#41464a',
      kind: 'warehouse',
    },
    collider: {
      id: 'lm_ind_godown',
      label: 'East Godown #4',
      x: 342,
      z: -36,
      width: 26,
      depth: 14.5,
      height: 7.6,
      kind: 'warehouse',
    },
    doorLocalOffset: { x: 0, y: 0, z: 7.9 },
    extraProps: [
      { id: 'ind_trk1', kind: 'truck', x: 326, z: -22, rotY: Math.PI * 0.5, color: '#2b5876' },
      { id: 'ind_chim', kind: 'chimney', x: 356, z: -50 },
      { id: 'ind_wt', kind: 'water_tower', x: 324, z: -52 },
    ],
  },
  {
    id: 'lm_ind_factory',
    districtId: 'industrial_yards',
    chunkCx: 3,
    chunkCz: 0,
    structure: {
      id: 'lm_ind_factory',
      label: 'Carpet Weaving Mill',
      x: 398,
      z: 36,
      width: 28,
      depth: 16,
      height: 8.2,
      color: '#9c9286',
      trimColor: '#5c3c2a',
      kind: 'warehouse',
    },
    collider: {
      id: 'lm_ind_factory',
      label: 'Carpet Weaving Mill',
      x: 398,
      z: 36,
      width: 28,
      depth: 16,
      height: 8.2,
      kind: 'warehouse',
    },
    extraProps: [
      { id: 'ind_trk2', kind: 'truck', x: 378, z: 22, rotY: -Math.PI * 0.5, color: '#9c422c' },
      { id: 'ind_chim2', kind: 'chimney', x: 416, z: 48 },
    ],
  },

  // === DISTRICT 6: HIGHWAY CORRIDOR (z ≈ 365..390) ===
  {
    id: 'lm_hwy_dhaba',
    districtId: 'highway_corridor',
    chunkCx: -2,
    chunkCz: 3,
    structure: {
      id: 'lm_hwy_dhaba',
      label: 'Sher-e-Purvanchal Dhaba',
      x: -135,
      z: 366,
      width: 16,
      depth: 9.5,
      height: 4.5,
      color: '#e0c69a',
      trimColor: '#9c3e24',
      kind: 'dhaba',
    },
    collider: {
      id: 'lm_hwy_dhaba',
      label: 'Sher-e-Purvanchal Dhaba',
      x: -135,
      z: 366,
      width: 16,
      depth: 9.5,
      height: 4.5,
      kind: 'dhaba',
    },
    doorLocalOffset: { x: 0, y: 0, z: 5.5 },
    extraProps: [
      { id: 'dh_trk', kind: 'truck', x: -148, z: 378, rotY: Math.PI * 0.5, color: '#b07b2c' },
      { id: 'dh_auto', kind: 'auto_rickshaw', x: -124, z: 376, rotY: 0.4 },
    ],
  },
  {
    id: 'lm_hwy_garage',
    districtId: 'highway_corridor',
    chunkCx: -2,
    chunkCz: 3,
    structure: {
      id: 'lm_hwy_garage',
      label: 'Mirzapur Motor Garage',
      x: -225,
      z: 366,
      width: 15.5,
      depth: 10.5,
      height: 5.2,
      color: '#8f989e',
      trimColor: '#c8372d',
      kind: 'garage',
    },
    collider: {
      id: 'lm_hwy_garage',
      label: 'Mirzapur Motor Garage',
      x: -225,
      z: 366,
      width: 15.5,
      depth: 10.5,
      height: 5.2,
      kind: 'warehouse',
    },
    doorLocalOffset: { x: 0, y: 0, z: 5.9 },
    extraProps: [
      { id: 'gr_auto', kind: 'auto_rickshaw', x: -214, z: 376, rotY: -0.35 },
    ],
  },
  {
    id: 'lm_hwy_pump',
    districtId: 'highway_corridor',
    chunkCx: 0,
    chunkCz: 3,
    structure: {
      id: 'lm_hwy_pump',
      label: 'Bharat Petrol Pump',
      x: 92,
      z: 366,
      width: 16,
      depth: 9.5,
      height: 5.8,
      color: '#e8e5df',
      trimColor: '#1f5ea8',
      kind: 'pump',
    },
    collider: {
      id: 'lm_hwy_pump',
      label: 'Bharat Petrol Pump',
      x: 92,
      z: 366,
      width: 6.2,
      depth: 4.4,
      height: 4.0,
      kind: 'pump',
    },
    extraProps: [
      { id: 'pmp_auto', kind: 'auto_rickshaw', x: 103, z: 375, rotY: 0 },
      { id: 'pmp_suv', kind: 'black_suv', x: 82, z: 376, rotY: Math.PI * 0.5 },
    ],
  },

  // === DISTRICT 7: RURAL VILLAGES & FARMLAND ===
  {
    id: 'lm_rural_kiln',
    districtId: 'rural_farmland',
    chunkCx: -3,
    chunkCz: -3,
    structure: {
      id: 'lm_rural_kiln',
      label: 'Katra Brick Kiln',
      x: -290,
      z: -345,
      width: 14,
      depth: 9.0,
      height: 4.2,
      color: '#b05b3c',
      trimColor: '#693220',
      kind: 'shed',
    },
    collider: {
      id: 'lm_rural_kiln',
      label: 'Katra Brick Kiln',
      x: -290,
      z: -345,
      width: 14,
      depth: 9.0,
      height: 4.2,
      kind: 'shed',
    },
    extraProps: [
      { id: 'rur_chim', kind: 'brick_kiln', x: -290, z: -345 },
      { id: 'rur_pump', kind: 'handpump', x: -265, z: -318 },
    ],
  },

  // === DISTRICT 8: RIVERFRONT OUTSKIRTS ===
  {
    id: 'lm_river_hideout',
    districtId: 'riverfront_outskirts',
    chunkCx: 3,
    chunkCz: -5,
    structure: {
      id: 'lm_river_hideout',
      label: 'Ghat Hideout Godown',
      x: 392,
      z: -492,
      width: 15.5,
      depth: 9.5,
      height: 5.4,
      color: '#918779',
      trimColor: '#4a463d',
      kind: 'warehouse',
    },
    collider: {
      id: 'lm_river_hideout',
      label: 'Ghat Hideout Godown',
      x: 392,
      z: -492,
      width: 15.5,
      depth: 9.5,
      height: 5.4,
      kind: 'warehouse',
    },
    extraProps: [
      { id: 'riv_ghat', kind: 'ghat_steps', x: 356, z: -522 },
      { id: 'riv_jet', kind: 'jetty', x: 392, z: -526 },
      { id: 'riv_boat1', kind: 'boat', x: 382, z: -538, rotY: 0.2 },
      { id: 'riv_boat2', kind: 'boat', x: 404, z: -540, rotY: -0.35 },
      { id: 'riv_twr', kind: 'watch_tower', x: 416, z: -496 },
    ],
  },
];

export const FARMLAND_PATCHES: FieldPatchDef[] = [
  // Rural Farmland: lush green irrigated wheat, clover & orchard fields (zero sand/barren patches)
  { id: 'fld_m1', x: -245, z: -195, width: 78, depth: 56, color: '#58823c', stripeColor: '#446a2d', kind: 'wheat' },
  { id: 'fld_m2', x: -405, z: -195, width: 74, depth: 58, color: '#4f7a38', stripeColor: '#3d6329', kind: 'grass' },
  { id: 'fld_w1', x: -250, z: -400, width: 84, depth: 62, color: '#5f8a3f', stripeColor: '#4a7030', kind: 'wheat' },
  { id: 'fld_w2', x: -95, z: -395, width: 76, depth: 58, color: '#56803b', stripeColor: '#42662c', kind: 'wheat' },
  { id: 'fld_m3', x: -395, z: -395, width: 78, depth: 64, color: '#4b7335', stripeColor: '#3b5c28', kind: 'orchard' },
  { id: 'fld_g1', x: -90, z: -205, width: 68, depth: 52, color: '#5d883f', stripeColor: '#496e30', kind: 'wheat' },
  // Tripathi Estate manicured lawns & mango orchard
  { id: 'fld_o1', x: 385, z: -285, width: 66, depth: 54, color: '#486e32', stripeColor: '#385726', kind: 'orchard' },
  { id: 'fld_e_lawn', x: 240, z: -190, width: 74, depth: 48, color: '#4f7e3a', stripeColor: '#3f682d', kind: 'grass' },
  // Residential Mohalla community park lawn
  { id: 'fld_moh_park', x: -320, z: 64, width: 66, depth: 46, color: '#4f7d3c', stripeColor: '#3d652e', kind: 'grass' },
  // Admin / Thana Civil Lines lawn
  { id: 'fld_adm_lawn', x: 165, z: 300, width: 76, depth: 52, color: '#527e3d', stripeColor: '#41662f', kind: 'grass' },
  // Highway Corridor green rest lawns flanking Purvanchal Highway
  { id: 'fld_hwy_w', x: -320, z: 440, width: 88, depth: 42, color: '#4d7738', stripeColor: '#3c602b', kind: 'grass' },
  { id: 'fld_hwy_e', x: 160, z: 440, width: 88, depth: 42, color: '#517c3b', stripeColor: '#3f642d', kind: 'grass' },
  // Riverfront Outskirts green embankment lawn
  { id: 'fld_riv_lawn', x: 160, z: -450, width: 86, depth: 50, color: '#4b7438', stripeColor: '#395c29', kind: 'grass' },
];

export function getLandmarksForChunk(cx: number, cz: number): HandcraftedLandmark[] {
  return DISTRICT_LANDMARKS.filter((l) => l.chunkCx === cx && l.chunkCz === cz);
}

export function getFieldPatchesForChunk(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): FieldPatchDef[] {
  return FARMLAND_PATCHES.filter(
    (p) => p.x >= minX && p.x < maxX && p.z >= minZ && p.z < maxZ,
  );
}
