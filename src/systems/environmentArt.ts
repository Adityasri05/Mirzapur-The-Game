import type { DistrictId } from '../types/game';

/**
 * Pure TypeScript environment art specification & deterministic placement module.
 * Zero Three.js / React imports so it can be audited directly by Node/tsx tests.
 *
 * Defines cohesive North Indian vernacular architecture profiles, original Hindi-style
 * fictional signage, regional street prop kits, clearance validators, and distant
 * skyline silhouettes across ALL 8 Mirzapur districts.
 */

export type RegionalPropKind =
  | 'produce_crate'
  | 'grain_sacks'
  | 'hanging_stall'
  | 'potted_plant'
  | 'pallet_stack'
  | 'steel_drum'
  | 'ghat_arch'
  | 'terrace_bench'
  | 'water_vessel'
  | 'dustbin_pair';

export interface DistrictFacadeProfile {
  districtId: DistrictId;
  displayLabel: string;
  wallPalette: readonly string[];
  trimPalette: readonly string[];
  brickBaseHex: string;
  awningPalette: readonly { base: string; stripe: string }[];
  shutterPalette: readonly string[];
  jharokhaChance: number;
  drapedAwningChance: number;
  acUnitChance: number;
  clotheslineChance: number;
  drainPipeChance: number;
  waterTankChance: number;
  domeChance: number;
  archCrownChance: number;
  hangingWaresChance: number;
  exposedBrickBase: boolean;
  regionalProps: readonly RegionalPropKind[];
  propTargetPerChunk: number;
}

export interface HindiSignSpec {
  id: string;
  districtId: DistrictId;
  hindi: string;
  subline: string;
  detail: string;
  bg: string;
  ink: string;
  accent: string;
  style: 'board' | 'notice' | 'banner';
}

export interface PropPlacementDef {
  id: string;
  kind: RegionalPropKind;
  districtId: DistrictId;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  tint: string;
  accent: string;
}

export interface StructureBox {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height?: number;
  kind?: string;
}

export interface RoadBox {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface ClearancePoint {
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface SkylineSilhouetteDef {
  id: string;
  x: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  depth: number;
  kind: 'domed_pavilion' | 'arch_arcade' | 'stepped_haveli' | 'minaret_pair';
  color: string;
  trimColor: string;
}

export const ALL_DISTRICT_IDS: readonly DistrictId[] = [
  'main_chowk',
  'residential_mohalla',
  'tripathi_estate',
  'admin_thana',
  'industrial_yards',
  'highway_corridor',
  'rural_farmland',
  'riverfront_outskirts',
] as const;

export const FACADE_PROFILES_BY_DISTRICT: Record<DistrictId, DistrictFacadeProfile> = {
  main_chowk: {
    districtId: 'main_chowk',
    displayLabel: 'Old North Indian Bazaar',
    wallPalette: ['#d8b989', '#cfa588', '#e0c796', '#b8c3b9', '#d2b291', '#9eb5bc'],
    trimPalette: ['#7d5e43', '#6b4938', '#8a6b4e', '#4c5f68'],
    brickBaseHex: '#944a34',
    awningPalette: [
      { base: '#d9a432', stripe: '#b87e1b' }, // ochre-yellow bazaar cloth
      { base: '#2c5c85', stripe: '#1e4060' }, // faded indigo-blue tarp
      { base: '#c46a2c', stripe: '#94491b' }, // burnt saffron/ochre
      { base: '#3d7055', stripe: '#2a4f3b' }, // market teal-green
    ],
    shutterPalette: ['#424b52', '#3c4a46', '#56433a', '#48505e'],
    jharokhaChance: 0.75,
    drapedAwningChance: 0.85,
    acUnitChance: 0.45,
    clotheslineChance: 0.25,
    drainPipeChance: 0.85,
    waterTankChance: 0.7,
    domeChance: 0.18,
    archCrownChance: 0.55,
    hangingWaresChance: 0.8,
    exposedBrickBase: true,
    regionalProps: ['produce_crate', 'grain_sacks', 'hanging_stall', 'dustbin_pair', 'water_vessel'],
    propTargetPerChunk: 5,
  },
  residential_mohalla: {
    districtId: 'residential_mohalla',
    displayLabel: 'Residential Mohalla Alley',
    wallPalette: ['#d7c5a5', '#c8b095', '#cf9c86', '#b8bfa8', '#c6c9c1', '#d8ba9a'],
    trimPalette: ['#7a614b', '#6d4e3f', '#576253', '#625649'],
    brickBaseHex: '#8d4c39',
    awningPalette: [
      { base: '#38627a', stripe: '#264457' },
      { base: '#b88332', stripe: '#8e6321' },
      { base: '#7d4d3e', stripe: '#5a352a' },
    ],
    shutterPalette: ['#484d52', '#524942', '#3c4c48'],
    jharokhaChance: 0.38,
    drapedAwningChance: 0.35,
    acUnitChance: 0.82,
    clotheslineChance: 0.78,
    drainPipeChance: 0.92,
    waterTankChance: 0.85,
    domeChance: 0.05,
    archCrownChance: 0.22,
    hangingWaresChance: 0.12,
    exposedBrickBase: true,
    regionalProps: ['potted_plant', 'water_vessel', 'dustbin_pair', 'terrace_bench'],
    propTargetPerChunk: 6,
  },
  tripathi_estate: {
    districtId: 'tripathi_estate',
    displayLabel: 'Sandstone Haveli Estate',
    wallPalette: ['#e0cfaf', '#d8c29f', '#d9bc94', '#cbb08a'],
    trimPalette: ['#8a3b2e', '#783327', '#9c5c39'],
    brickBaseHex: '#8c3e2f',
    awningPalette: [
      { base: '#8c2f27', stripe: '#66201a' },
      { base: '#b88d3a', stripe: '#8c6825' },
    ],
    shutterPalette: ['#3d2a20', '#4a3529'],
    jharokhaChance: 0.92,
    drapedAwningChance: 0.25,
    acUnitChance: 0.4,
    clotheslineChance: 0.08,
    drainPipeChance: 0.55,
    waterTankChance: 0.35,
    domeChance: 0.82,
    archCrownChance: 0.92,
    hangingWaresChance: 0.05,
    exposedBrickBase: false,
    regionalProps: ['potted_plant', 'terrace_bench', 'ghat_arch', 'water_vessel'],
    propTargetPerChunk: 5,
  },
  admin_thana: {
    districtId: 'admin_thana',
    displayLabel: 'Civic Thana Quarter',
    wallPalette: ['#dfc78c', '#d5bd86', '#cbb88b', '#e2d1a1'],
    trimPalette: ['#8f392e', '#7c3027', '#263c59'],
    brickBaseHex: '#943a30',
    awningPalette: [
      { base: '#244061', stripe: '#192d45' },
      { base: '#a63e2e', stripe: '#7d2c20' },
    ],
    shutterPalette: ['#323d4a', '#42474c'],
    jharokhaChance: 0.22,
    drapedAwningChance: 0.28,
    acUnitChance: 0.65,
    clotheslineChance: 0.05,
    drainPipeChance: 0.8,
    waterTankChance: 0.72,
    domeChance: 0.36,
    archCrownChance: 0.78,
    hangingWaresChance: 0.0,
    exposedBrickBase: true,
    regionalProps: ['terrace_bench', 'dustbin_pair', 'potted_plant'],
    propTargetPerChunk: 5,
  },
  industrial_yards: {
    districtId: 'industrial_yards',
    displayLabel: 'Industrial Godown Yards',
    wallPalette: ['#9ea39f', '#a69d90', '#8f989c', '#b0a594', '#978e82'],
    trimPalette: ['#52595e', '#694e3f', '#444b52'],
    brickBaseHex: '#7c4334',
    awningPalette: [
      { base: '#4a5a66', stripe: '#35424b' },
      { base: '#7d4d2f', stripe: '#5a3620' },
    ],
    shutterPalette: ['#3a434a', '#4a3d36', '#333b42'],
    jharokhaChance: 0.0,
    drapedAwningChance: 0.16,
    acUnitChance: 0.24,
    clotheslineChance: 0.04,
    drainPipeChance: 0.78,
    waterTankChance: 0.88,
    domeChance: 0.0,
    archCrownChance: 0.06,
    hangingWaresChance: 0.0,
    exposedBrickBase: true,
    regionalProps: ['pallet_stack', 'steel_drum', 'grain_sacks', 'dustbin_pair'],
    propTargetPerChunk: 7,
  },
  highway_corridor: {
    districtId: 'highway_corridor',
    displayLabel: 'Arterial Market Avenue',
    wallPalette: ['#d5be96', '#c9b194', '#c5c7ba', '#a8bbc0', '#d4a387'],
    trimPalette: ['#7e4230', '#385769', '#8c693a'],
    brickBaseHex: '#924834',
    awningPalette: [
      { base: '#cf8e2d', stripe: '#a36c1b' },
      { base: '#2c5f7d', stripe: '#1e4257' },
      { base: '#a63e2e', stripe: '#7a2c20' },
    ],
    shutterPalette: ['#3e474f', '#4e4138', '#31444c'],
    jharokhaChance: 0.34,
    drapedAwningChance: 0.68,
    acUnitChance: 0.42,
    clotheslineChance: 0.22,
    drainPipeChance: 0.72,
    waterTankChance: 0.68,
    domeChance: 0.16,
    archCrownChance: 0.34,
    hangingWaresChance: 0.42,
    exposedBrickBase: true,
    regionalProps: ['produce_crate', 'grain_sacks', 'steel_drum', 'water_vessel', 'terrace_bench'],
    propTargetPerChunk: 6,
  },
  rural_farmland: {
    districtId: 'rural_farmland',
    displayLabel: 'Rural Vernacular Hamlet',
    wallPalette: ['#c9a982', '#d2be96', '#bc8c6d', '#d9ceb5'],
    trimPalette: ['#7a5235', '#8c4430', '#5e4938'],
    brickBaseHex: '#944d36',
    awningPalette: [
      { base: '#9e5d2c', stripe: '#75411c' },
      { base: '#c49635', stripe: '#946f22' },
    ],
    shutterPalette: ['#523c2c', '#453528'],
    jharokhaChance: 0.12,
    drapedAwningChance: 0.42,
    acUnitChance: 0.04,
    clotheslineChance: 0.65,
    drainPipeChance: 0.32,
    waterTankChance: 0.3,
    domeChance: 0.08,
    archCrownChance: 0.14,
    hangingWaresChance: 0.18,
    exposedBrickBase: true,
    regionalProps: ['grain_sacks', 'water_vessel', 'potted_plant', 'terrace_bench'],
    propTargetPerChunk: 5,
  },
  riverfront_outskirts: {
    districtId: 'riverfront_outskirts',
    displayLabel: 'Sandstone Ghat Riverfront',
    wallPalette: ['#d8c4a0', '#cdb28d', '#bfa684', '#c9c0ad', '#9eb8b8'],
    trimPalette: ['#874a34', '#7d5f41', '#466166'],
    brickBaseHex: '#8d4632',
    awningPalette: [
      { base: '#cc8a29', stripe: '#9c6619' },
      { base: '#2c6678', stripe: '#1e4957' },
      { base: '#a8472e', stripe: '#7c321f' },
    ],
    shutterPalette: ['#4a3c32', '#394c52'],
    jharokhaChance: 0.52,
    drapedAwningChance: 0.46,
    acUnitChance: 0.14,
    clotheslineChance: 0.38,
    drainPipeChance: 0.55,
    waterTankChance: 0.45,
    domeChance: 0.58,
    archCrownChance: 0.72,
    hangingWaresChance: 0.25,
    exposedBrickBase: false,
    regionalProps: ['ghat_arch', 'terrace_bench', 'water_vessel', 'potted_plant'],
    propTargetPerChunk: 5,
  },
};

export const REGIONAL_SIGN_CATALOG: readonly HindiSignSpec[] = [
  // Main Chowk Bazaar
  {
    id: 'sign_chowk_masala',
    districtId: 'main_chowk',
    hindi: 'किराना व मसाला',
    subline: 'SHUDDH MASALA · MIRZAPUR',
    detail: 'Dal · Chawal · Desi Ghee',
    bg: '#1c3b2a',
    ink: '#f8e9c6',
    accent: '#e3b242',
    style: 'board',
  },
  {
    id: 'sign_chowk_kapda',
    districtId: 'main_chowk',
    hindi: 'वस्त्र भण्डार',
    subline: 'HANDLOOM & SILK HOUSE',
    detail: 'Banarasi · Cotton · Kurta',
    bg: '#611e1a',
    ink: '#fff0d4',
    accent: '#e6b84c',
    style: 'board',
  },
  {
    id: 'sign_chowk_mithai',
    districtId: 'main_chowk',
    hindi: 'मिष्ठान्न भण्डार',
    subline: 'SHARMA SWEETS · EST. 1968',
    detail: 'Jalebi · Samosa · Lassi',
    bg: '#7d3414',
    ink: '#ffe8b5',
    accent: '#f0b83a',
    style: 'board',
  },
  {
    id: 'sign_chowk_chai',
    districtId: 'main_chowk',
    hindi: 'चाय एवं जलपान',
    subline: 'KULLAD CHAI · TAPRI',
    detail: 'Subah 6 Se Raat 10',
    bg: '#4f1e18',
    ink: '#fff1d1',
    accent: '#e8a838',
    style: 'board',
  },
  {
    id: 'sign_chowk_notice',
    districtId: 'main_chowk',
    hindi: 'सूचना',
    subline: 'BAZAAR SAMITI',
    detail: 'Safai Rakhein · Shanti Banayein',
    bg: '#dfd2b5',
    ink: '#2b211a',
    accent: '#8c3123',
    style: 'notice',
  },
  // Residential Mohalla
  {
    id: 'sign_res_kirana',
    districtId: 'residential_mohalla',
    hindi: 'दैनिक स्टोर',
    subline: 'MOHALLA PROVISION',
    detail: 'Doodh · Bread · Recharge',
    bg: '#234a5e',
    ink: '#f0eadb',
    accent: '#e3b242',
    style: 'board',
  },
  {
    id: 'sign_res_notice',
    districtId: 'residential_mohalla',
    hindi: 'किराया सूचना',
    subline: 'KAMRA KHALI HAI',
    detail: 'Sampark: Mohalla Chowk',
    bg: '#e0d6be',
    ink: '#24201c',
    accent: '#1d4e66',
    style: 'notice',
  },
  {
    id: 'sign_res_tuition',
    districtId: 'residential_mohalla',
    hindi: 'अध्ययन केंद्र',
    subline: 'VIDYA CLASSES',
    detail: 'Ganit · Vigyan · Hindi',
    bg: '#384f36',
    ink: '#f4eedd',
    accent: '#dfab3b',
    style: 'banner',
  },
  // Tripathi Estate
  {
    id: 'sign_est_niwas',
    districtId: 'tripathi_estate',
    hindi: 'त्रिपाठी निवास',
    subline: 'KOTHI MARG · MIRZAPUR',
    detail: 'Pravesh Anumati Anivarya',
    bg: '#2c1714',
    ink: '#f0cf84',
    accent: '#b83428',
    style: 'board',
  },
  {
    id: 'sign_est_bagh',
    districtId: 'tripathi_estate',
    hindi: 'अतिथि कक्ष',
    subline: 'ESTATE PAVILION',
    detail: 'Samman · Maryada',
    bg: '#40211c',
    ink: '#f4dfb0',
    accent: '#cfa042',
    style: 'notice',
  },
  // Admin / Thana
  {
    id: 'sign_thana_main',
    districtId: 'admin_thana',
    hindi: 'पुलिस थाना',
    subline: 'MIRZAPUR NAGAR',
    detail: 'Suraksha · Seva · Sahyog',
    bg: '#1c3554',
    ink: '#ffffff',
    accent: '#c8372d',
    style: 'board',
  },
  {
    id: 'sign_thana_notice',
    districtId: 'admin_thana',
    hindi: 'लोक सूचना',
    subline: 'NAGAR PALIKA',
    detail: 'Helmet Avashya Pahnein',
    bg: '#e6dcc5',
    ink: '#1e2833',
    accent: '#9c2d24',
    style: 'notice',
  },
  // Industrial Yards
  {
    id: 'sign_ind_godown',
    districtId: 'industrial_yards',
    hindi: 'गोदाम नं. ४',
    subline: 'VINDHYA FREIGHT DEPOT',
    detail: 'Thok Vyapar · Loading Yard',
    bg: '#2f3d47',
    ink: '#f0e6d0',
    accent: '#d99830',
    style: 'board',
  },
  {
    id: 'sign_ind_iron',
    districtId: 'industrial_yards',
    hindi: 'लौह एवं हार्डवेयर',
    subline: 'PURVANCHAL STEEL',
    detail: 'Pipes · Sheets · Welding',
    bg: '#4a2b20',
    ink: '#f2e4cc',
    accent: '#e0a738',
    style: 'board',
  },
  // Highway Corridor
  {
    id: 'sign_hwy_dhaba',
    districtId: 'highway_corridor',
    hindi: 'विंध्य ढाबा',
    subline: 'SHUDDH SHAKAHARI',
    detail: 'Tandoori Roti · Dal Tadka',
    bg: '#78261a',
    ink: '#ffebc2',
    accent: '#ebb23a',
    style: 'board',
  },
  {
    id: 'sign_hwy_garage',
    districtId: 'highway_corridor',
    hindi: 'मोटर गैराज',
    subline: 'PUNCTURE · SERVICE',
    detail: '24 Ghante Uplabdh',
    bg: '#1c3e52',
    ink: '#edf2f4',
    accent: '#e3aa38',
    style: 'board',
  },
  {
    id: 'sign_hwy_mile',
    districtId: 'highway_corridor',
    hindi: 'सावधान',
    subline: 'DHEERE CHALEIN',
    detail: 'Aage Chowk · Bazaar Kshetra',
    bg: '#d9a432',
    ink: '#1f1c18',
    accent: '#1f1c18',
    style: 'notice',
  },
  // Rural Farmland
  {
    id: 'sign_rur_beej',
    districtId: 'rural_farmland',
    hindi: 'बीज एवं खाद',
    subline: 'KISAN SEVA KENDRA',
    detail: 'Gehu · Dhan · Sarson',
    bg: '#2c5432',
    ink: '#f2edd7',
    accent: '#e5b842',
    style: 'board',
  },
  {
    id: 'sign_rur_notice',
    districtId: 'rural_farmland',
    hindi: 'ग्राम पंचायत',
    subline: 'JAL SANRAKSHAN',
    detail: 'Paani Bachayein',
    bg: '#e3dac4',
    ink: '#292219',
    accent: '#2c5e3a',
    style: 'notice',
  },
  // Riverfront Outskirts
  {
    id: 'sign_riv_ghat',
    districtId: 'riverfront_outskirts',
    hindi: 'गंगा घाट मार्ग',
    subline: 'NAUKA VIHAR · SNAN',
    detail: 'Subah Aarti · 5:30 AM',
    bg: '#1e4b59',
    ink: '#f5ecd8',
    accent: '#e6b240',
    style: 'board',
  },
  {
    id: 'sign_riv_notice',
    districtId: 'riverfront_outskirts',
    hindi: 'घाट सूचना',
    subline: 'SWACHH GHAT',
    detail: 'Nadi Mein Kachra Na Dalein',
    bg: '#e0d6be',
    ink: '#1d2d33',
    accent: '#256070',
    style: 'notice',
  },
];

/**
 * Distant low-poly original masonry arch & domed skyline silhouette clusters placed
 * outside the playable perimeter so horizon views echo a dense old North Indian city.
 */
export const SKYLINE_SILHOUETTES: readonly SkylineSilhouetteDef[] = [
  // North riverfront distant ghat arches & domes across the Ganga
  { id: 'sky_n1', x: -240, z: -618, yaw: 0, width: 34, height: 18, depth: 12, kind: 'domed_pavilion', color: '#b89f82', trimColor: '#8d5b44' },
  { id: 'sky_n2', x: -160, z: -626, yaw: 0.08, width: 42, height: 13, depth: 10, kind: 'arch_arcade', color: '#c4ab8c', trimColor: '#915c42' },
  { id: 'sky_n3', x: -75, z: -622, yaw: -0.05, width: 28, height: 21, depth: 14, kind: 'minaret_pair', color: '#b59d82', trimColor: '#7d503c' },
  { id: 'sky_n4', x: 18, z: -632, yaw: 0.03, width: 46, height: 15, depth: 11, kind: 'stepped_haveli', color: '#c7af91', trimColor: '#8a4b38' },
  { id: 'sky_n5', x: 120, z: -624, yaw: -0.06, width: 32, height: 19, depth: 12, kind: 'domed_pavilion', color: '#b39a7d', trimColor: '#844e39' },
  { id: 'sky_n6', x: 225, z: -628, yaw: 0.04, width: 38, height: 14, depth: 10, kind: 'arch_arcade', color: '#c2a98c', trimColor: '#89563e' },
  { id: 'sky_n7', x: 340, z: -618, yaw: -0.07, width: 30, height: 22, depth: 13, kind: 'minaret_pair', color: '#ad9479', trimColor: '#7d4d3a' },
  // West old city skyline
  { id: 'sky_w1', x: -622, z: -180, yaw: Math.PI * 0.5, width: 36, height: 16, depth: 12, kind: 'stepped_haveli', color: '#bfa689', trimColor: '#8c533c' },
  { id: 'sky_w2', x: -628, z: -60, yaw: Math.PI * 0.5, width: 30, height: 20, depth: 12, kind: 'domed_pavilion', color: '#c7b093', trimColor: '#8a4f38' },
  { id: 'sky_w3', x: -620, z: 75, yaw: Math.PI * 0.5, width: 40, height: 14, depth: 11, kind: 'arch_arcade', color: '#b89e80', trimColor: '#804c37' },
  { id: 'sky_w4', x: -624, z: 220, yaw: Math.PI * 0.5, width: 32, height: 19, depth: 12, kind: 'minaret_pair', color: '#bfa78a', trimColor: '#7d4e39' },
  // East skyline
  { id: 'sky_e1', x: 620, z: -190, yaw: -Math.PI * 0.5, width: 34, height: 17, depth: 12, kind: 'stepped_haveli', color: '#c2aa8d', trimColor: '#844e39' },
  { id: 'sky_e2', x: 628, z: -20, yaw: -Math.PI * 0.5, width: 30, height: 20, depth: 12, kind: 'domed_pavilion', color: '#b69f84', trimColor: '#7e4e3a' },
  { id: 'sky_e3', x: 622, z: 140, yaw: -Math.PI * 0.5, width: 44, height: 13, depth: 10, kind: 'arch_arcade', color: '#b8a086', trimColor: '#82523d' },
  // South horizon beyond highway corridor
  { id: 'sky_s1', x: -240, z: 624, yaw: Math.PI, width: 38, height: 16, depth: 12, kind: 'arch_arcade', color: '#b9a287', trimColor: '#804f3a' },
  { id: 'sky_s2', x: -40, z: 632, yaw: Math.PI, width: 32, height: 21, depth: 13, kind: 'domed_pavilion', color: '#c4ab8e', trimColor: '#8b4e38' },
  { id: 'sky_s3', x: 165, z: 626, yaw: Math.PI, width: 34, height: 18, depth: 12, kind: 'minaret_pair', color: '#b69f84', trimColor: '#7b4c39' },
];

export function hashStringSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0) || 1;
}

export function createSeededRng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483647) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getFacadeProfile(districtId: DistrictId): DistrictFacadeProfile {
  return FACADE_PROFILES_BY_DISTRICT[districtId] ?? FACADE_PROFILES_BY_DISTRICT.rural_farmland;
}

export function getSignsForDistrict(districtId: DistrictId): HindiSignSpec[] {
  const list = REGIONAL_SIGN_CATALOG.filter((s) => s.districtId === districtId);
  return list.length > 0 ? list : [REGIONAL_SIGN_CATALOG[0]];
}

export function pickSignForStructure(districtId: DistrictId, seedKey: string): HindiSignSpec {
  if(seedKey==='house_sw1')return {...getSignsForDistrict(districtId)[0],id:seedKey,hindi:'अपना घर',subline:'CHOWK HOUSE',detail:'24 • Old Quarters',bg:'#17494b',ink:'#fff5d8',style:'board'};
  const list = getSignsForDistrict(districtId);
  return list[hashStringSeed(seedKey) % list.length];
}

export function isPropPlacementClear(
  x: number,
  z: number,
  propRadius: number,
  structures: readonly StructureBox[],
  roads: readonly RoadBox[],
  protectedPoints: readonly ClearancePoint[] = [],
  roadMargin = 1.6,
  buildingMargin = 0.65,
): boolean {
  // Never obstruct roads (leave generous vehicle + pedestrian kerb margin)
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (
      Math.abs(x - r.x) < r.width * 0.5 + propRadius + roadMargin &&
      Math.abs(z - r.z) < r.depth * 0.5 + propRadius + roadMargin
    ) {
      return false;
    }
  }

  // Never interpenetrate building footprints
  for (let i = 0; i < structures.length; i++) {
    const s = structures[i];
    if (
      Math.abs(x - s.x) < s.width * 0.5 + propRadius + buildingMargin &&
      Math.abs(z - s.z) < s.depth * 0.5 + propRadius + buildingMargin
    ) {
      return false;
    }
  }

  // Never block doors, player spawn, mission triggers, or seat anchors
  for (let i = 0; i < protectedPoints.length; i++) {
    const p = protectedPoints[i];
    const minDist = p.radius + propRadius;
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < minDist * minDist) {
      return false;
    }
  }

  return true;
}

const PROP_RADII: Record<RegionalPropKind, number> = {
  produce_crate: 0.72,
  grain_sacks: 0.62,
  hanging_stall: 1.05,
  potted_plant: 0.42,
  pallet_stack: 0.95,
  steel_drum: 0.55,
  ghat_arch: 1.65,
  terrace_bench: 0.9,
  water_vessel: 0.48,
  dustbin_pair: 0.52,
};

/**
 * Deterministically generates regional North Indian street props flanking buildings
 * inside a streamed chunk while strictly preserving clearance around roads, doorways,
 * colliders, seat anchors, and mission/spawn points.
 */
export function generateDeterministicPropsForChunk(
  chunkKeyStr: string,
  districtId: DistrictId,
  centerX: number,
  centerZ: number,
  structures: readonly StructureBox[],
  roads: readonly RoadBox[],
  protectedPoints: readonly ClearancePoint[] = [],
  chunkHalfSize = 54,
): PropPlacementDef[] {
  const profile = getFacadeProfile(districtId);
  const rng = createSeededRng(hashStringSeed(`props_${chunkKeyStr}_${districtId}`));
  const placed: PropPlacementDef[] = [];
  const usedPoints: ClearancePoint[] = [...protectedPoints];

  const target = profile.propTargetPerChunk;
  const wallTintChoices = profile.awningPalette;

  // Prefer natural building frontage/side strips first
  for (let i = 0; i < structures.length && placed.length < target; i++) {
    const s = structures[i];
    if (s.kind === 'pump') continue;
    const kind = profile.regionalProps[Math.floor(rng() * profile.regionalProps.length)];
    const radius = PROP_RADII[kind];
    const side = rng() > 0.5 ? 1 : -1;
    const frontageZ = s.z + side * (s.depth * 0.5 + radius + 1.05);
    const offsetX = (rng() - 0.5) * Math.max(1.2, s.width * 0.62);
    const px = s.x + offsetX;
    const pz = frontageZ;

    if (
      Math.abs(px - centerX) > chunkHalfSize ||
      Math.abs(pz - centerZ) > chunkHalfSize
    ) {
      continue;
    }

    if (!isPropPlacementClear(px, pz, radius, structures, roads, usedPoints)) {
      continue;
    }

    const palettePick = wallTintChoices[Math.floor(rng() * wallTintChoices.length)];
    placed.push({
      id: `envp_${chunkKeyStr}_${placed.length}`,
      kind,
      districtId,
      x: px,
      z: pz,
      yaw: side > 0 ? 0 : Math.PI,
      scale: 0.92 + rng() * 0.22,
      tint: palettePick.base,
      accent: palettePick.stripe,
    });
    usedPoints.push({ x: px, z: pz, radius: radius + 1.4 });
  }

  // Fallback open-yard scatter only when building frontages didn't fill the chunk budget
  let tries = 0;
  while (placed.length < Math.min(target, 4) && tries < 18) {
    tries++;
    const kind = profile.regionalProps[Math.floor(rng() * profile.regionalProps.length)];
    const radius = PROP_RADII[kind];
    const px = centerX + (rng() - 0.5) * (chunkHalfSize * 1.5);
    const pz = centerZ + (rng() - 0.5) * (chunkHalfSize * 1.5);
    if (!isPropPlacementClear(px, pz, radius, structures, roads, usedPoints, 2.2, 1.2)) {
      continue;
    }
    const palettePick = wallTintChoices[Math.floor(rng() * wallTintChoices.length)];
    placed.push({
      id: `envp_${chunkKeyStr}_${placed.length}`,
      kind,
      districtId,
      x: px,
      z: pz,
      yaw: rng() * Math.PI * 2,
      scale: 0.92 + rng() * 0.22,
      tint: palettePick.base,
      accent: palettePick.stripe,
    });
    usedPoints.push({ x: px, z: pz, radius: radius + 2.2 });
  }

  return placed;
}

export function getEnvironmentCoverageStats() {
  const districts = ALL_DISTRICT_IDS.map((id) => {
    const p = FACADE_PROFILES_BY_DISTRICT[id];
    const signs = getSignsForDistrict(id);
    return {
      districtId: id,
      displayLabel: p.displayLabel,
      wallColors: p.wallPalette.length,
      awningPairs: p.awningPalette.length,
      signs: signs.length,
      propKinds: p.regionalProps.length,
      hasJharokha: p.jharokhaChance > 0,
      hasAcUnits: p.acUnitChance > 0,
      hasDomes: p.domeChance > 0,
    };
  });

  return {
    totalDistricts: districts.length,
    totalUniqueSigns: REGIONAL_SIGN_CATALOG.length,
    totalSkylineClusters: SKYLINE_SILHOUETTES.length,
    districts,
  };
}
