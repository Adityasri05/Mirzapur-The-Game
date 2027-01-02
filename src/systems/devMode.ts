import {point,airportPoint,airportYaw} from '../world/transit';
import type { Vec3 } from '../types/game';
import { INITIAL_PLAYER_SPAWN } from '../data/worldLayout';

/**
 * Developer testing tools are enabled ONLY in Vite dev mode or when
 * explicitly opted in via `?dev=1` in the URL. Normal player builds
 * have the F2 panel and physics debug wireframes completely disabled.
 */
export function isDevToolsEnabled(): boolean {
  if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) return true;
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('dev') === '1';
  } catch {
    return false;
  }
}

export interface DevTeleportSpot {
  id: string;
  label: string;
  pos: Vec3;
  yaw: number;
}

/**
 * Predefined safe test coordinates verified clear of all BUILDING_COLLIDERS.
 */
export const DEV_TELEPORT_SPOTS: DevTeleportSpot[] = [
  {
    id: 'tea_stall',
    label: 'Tea Stall Spawn',
    pos: { ...INITIAL_PLAYER_SPAWN.pos },
    yaw: INITIAL_PLAYER_SPAWN.yaw,
  },
  {
    id: 'bike_bay',
    label: 'Motorcycle Bay',
    pos: { x: 1.5, y: 0, z: 6.9 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'bazaar',
    label: 'Local Bazaar',
    pos: { x: -4.2, y: 0, z: -5.6 },
    yaw: 0,
  },
  {
    id: 'ghanta_ghar',
    label: 'Ghanta Ghar',
    pos: { x: 0.2, y: 0, z: 14.8 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'chowk_traffic',
    label: 'Chowk Crossing',
    pos: { x: 18.0, y: 0, z: -4.6 },
    yaw: Math.PI,
  },
  {
    id: 'haveli_gate',
    label: 'Mansion Gate',
    pos: { x: 42, y: 0, z: -8.5 },
    yaw: 0,
  },
  {
    id: 'haveli_courtyard',
    label: 'Haveli Courtyard',
    pos: { x: 42, y: 0, z: -18.5 },
    yaw: 0,
  },
  {
    id: 'police_station',
    label: 'Police Station',
    pos: { x: 38, y: 0, z: 14.2 },
    yaw: Math.PI,
  },
  {
    id: 'residential',
    label: 'Old Quarters',
    pos: { x: -17.5, y: 0, z: 16.5 },
    yaw: Math.PI * 0.5,
  },
  { id: 'mandir_lane', label: 'Mandir Gali', pos: { x: -48, y: 0, z: -12 }, yaw: 0 },
  { id: 'chai_lane', label: 'Chai Gali', pos: { x: -40, y: 0, z: -67 }, yaw: -Math.PI / 2 },
  {id:'regional_train',label:'South Platform',pos:{...point(0,0,8),y:0},yaw:0},
  {id:'regional_heli',label:'South Helipad',pos:{...point(0,0,70),y:0},yaw:0},
  {id:'regional_gate',label:'East Airport',pos:{...airportPoint(1,0,56),y:0},yaw:airportYaw(1)},
  { id:'west_span',label:'West Crossing',pos:{x:-182,y:0,z:-534},yaw:0 },
  { id:'east_span',label:'East Crossing',pos:{x:302,y:0,z:-534},yaw:0 },
  { id:'house_test',label:'Mohalla Door',pos:{x:-24,y:0,z:16.2},yaw:Math.PI },
  { id:'school_test',label:'Public School',pos:{x:181,y:0,z:-6.8},yaw:0 },
  { id:'forest_tour',label:'Forest Trail',pos:{x:1217,y:0,z:4},yaw:-2.4 },
  { id:'ghat_tour',label:'Ganga Ghat',pos:{x:676,y:0,z:-566},yaw:Math.PI },
  { id:'ridge_tour',label:'Hill Pass',pos:{x:-1000,y:0,z:-520},yaw:Math.PI/2 },
  { id: 'car_review', label: 'Market Sedan', pos: {x:-20.3,y:0,z:9.3}, yaw:1.12 },
  { id: 'gallery', label: 'Galleria', pos: {x:99,y:0,z:-3}, yaw:0 },
  { id: 'pitch', label: 'Azad Ground', pos: {x:-100,y:0,z:-99}, yaw:0 },
  { id: 'ghat_swim', label: 'Swim Test', pos: {x:90,y:0,z:-535}, yaw:0 },
  { id: 'ghat_bank', label: 'Ganga Shore', pos: {x:90,y:0,z:-526}, yaw:0 },
  { id: 'mohalla_lane', label: 'Mohalla Gali', pos: { x: -113, y: 0, z: 56 }, yaw: Math.PI / 2 },
  {
    id: 'outskirts',
    label: 'West Edge',
    pos: { x: -48, y: 0, z: 0 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'industrial_yards',
    label: 'East Godown #4',
    pos: { x: 342, y: 0, z: -24 },
    yaw: 0,
  },
  {
    id: 'estate_haveli',
    label: 'Estate Haveli',
    pos: { x: 240, y: 0, z: -228 },
    yaw: 0,
  },
  {
    id: 'admin_thana',
    label: 'District Police HQ',
    pos: { x: 240, y: 0, z: 224 },
    yaw: Math.PI,
  },
  {
    id: 'highway_dhaba',
    label: 'Highway Dhaba',
    pos: { x: -135, y: 0, z: 376 },
    yaw: 0,
  },
  {
    id: 'highway_garage',
    label: 'Motor Garage',
    pos: { x: -225, y: 0, z: 376 },
    yaw: 0,
  },
  {
    id: 'highway_pump',
    label: 'Petrol Pump',
    pos: { x: 92, y: 0, z: 378 },
    yaw: 0,
  },
  {
    id: 'rural_farmland',
    label: 'Farmland North',
    pos: { x: -180, y: 0, z: -300 },
    yaw: 0,
  },
  {
    id: 'riverfront_outskirts',
    label: 'River Bridge',
    pos: { x: 300, y: 0, z: -512 },
    yaw: Math.PI,
  },
];
