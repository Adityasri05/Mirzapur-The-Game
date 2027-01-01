import {parkingBays} from './streetRoutes';
import { getDistrictAt } from '../world/worldConfig';
import type { FleetVehicleSpawnDef, VehicleCategory, VehicleSpec } from '../types/game';
import { INITIAL_BIKE_SPAWN } from './worldLayout';

/**
 * Modular Vehicle Category Specifications (Milestone 3B)
 * Eight genuinely distinct handling profiles, dimensions, mass, speed, audio, and cameras.
 */
export const VEHICLE_SPECS: Record<VehicleCategory, VehicleSpec> = {
  motorcycle: {
    category: 'motorcycle',
    displayName: 'Cruiser Motorcycle',
    length: 2.15,
    width: 0.84,
    height: 1.15,
    wheelRadius: 0.34,
    wheelBase: 1.44,
    colliderHalfExtents: [0.42, 0.55, 1.05],
    driverSeatOffset: { x: 0, y: 0.18, z: 0.32 },
    cameraDist: 6.2,
    cameraHeight: 1.55,
    firstPersonEye: { x: 0, y: 1.52, z: 0.05 },
    maxHealth: 100,
    engineTone: 'thump',
    physics: {
      mass: 185,
      maxForwardSpeed: 19.5, // ~70 km/h
      maxReverseSpeed: -4.5,
      acceleration: 11.8,
      braking: 19.5,
      handbrakeDecel: 9.0,
      coastDrag: 2.1,
      steeringRate: 2.1,
      turnSpeedFalloff: 28,
      leanAngle: 0.28,
      isTwoWheeler: true,
      gearCount: 4,
      grip: 1.0,
    },
    defaultColors: ['#8f241f', '#2b3847', '#2d3b32', '#3a3430', '#5b4c38'],
  },

  scooter: {
    category: 'scooter',
    displayName: 'City Scooter',
    length: 1.85,
    width: 0.72,
    height: 1.08,
    wheelRadius: 0.24,
    wheelBase: 1.24,
    colliderHalfExtents: [0.36, 0.5, 0.9],
    driverSeatOffset: { x: 0, y: 0.12, z: 0.22 },
    cameraDist: 5.5,
    cameraHeight: 1.42,
    firstPersonEye: { x: 0, y: 1.42, z: 0.0 },
    maxHealth: 80,
    engineTone: 'buzz',
    physics: {
      mass: 110,
      maxForwardSpeed: 13.8, // ~50 km/h
      maxReverseSpeed: -3.2,
      acceleration: 9.2,
      braking: 17.0,
      handbrakeDecel: 10.0,
      coastDrag: 2.6,
      steeringRate: 2.45,
      turnSpeedFalloff: 22,
      leanAngle: 0.24,
      isTwoWheeler: true,
      gearCount: 1, // CVT
      grip: 0.96,
    },
    defaultColors: ['#d9cfc0', '#3f6e80', '#9c3a32', '#526b54', '#b88a44'],
  },

  auto: {
    category: 'auto',
    displayName: 'Auto-Rickshaw',
    length: 2.65,
    width: 1.32,
    height: 1.72,
    wheelRadius: 0.25,
    wheelBase: 1.92,
    colliderHalfExtents: [0.66, 0.84, 1.3],
    driverSeatOffset: { x: 0, y: 0.22, z: -0.35 },
    cameraDist: 6.4,
    cameraHeight: 2.1,
    firstPersonEye: { x: 0, y: 1.38, z: -0.38 },
    maxHealth: 95,
    engineTone: 'buzz',
    physics: {
      mass: 360,
      maxForwardSpeed: 13.0, // ~47 km/h
      maxReverseSpeed: -4.0,
      acceleration: 7.4,
      braking: 14.5,
      handbrakeDecel: 8.5,
      coastDrag: 2.3,
      steeringRate: 2.3,
      turnSpeedFalloff: 24,
      leanAngle: -0.09, // outward body roll on sharp turns!
      isTwoWheeler: false,
      gearCount: 4,
      grip: 0.88,
    },
    defaultColors: ['#2e5c3e', '#d9a441'],
  },

  sedan: {
    category: 'sedan',
    displayName: 'Classic Sedan',
    length: 4.35,
    width: 1.78,
    height: 1.44,
    wheelRadius: 0.34,
    wheelBase: 2.65,
    colliderHalfExtents: [0.89, 0.72, 2.12],
    driverSeatOffset: { x: 0.38, y: 0.14, z: -0.1 },
    cameraDist: 7.6,
    cameraHeight: 2.05,
    firstPersonEye: { x: 0.36, y: 1.18, z: -0.12 },
    maxHealth: 130,
    engineTone: 'smooth',
    physics: {
      mass: 1240,
      maxForwardSpeed: 23.0, // ~83 km/h
      maxReverseSpeed: -6.5,
      acceleration: 9.8,
      braking: 20.0,
      handbrakeDecel: 10.5,
      coastDrag: 1.65,
      steeringRate: 1.72,
      turnSpeedFalloff: 34,
      leanAngle: -0.055,
      isTwoWheeler: false,
      gearCount: 5,
      grip: 0.98,
    },
    defaultColors: ['#e5e0d5', '#32485c', '#7c2b26', '#4a5258', '#998258'],
  },

  suv: {
    category: 'suv',
    displayName: 'Fortified SUV',
    length: 4.65,
    width: 1.92,
    height: 1.88,
    wheelRadius: 0.42,
    wheelBase: 2.82,
    colliderHalfExtents: [0.96, 0.92, 2.28],
    driverSeatOffset: { x: 0.42, y: 0.38, z: -0.18 },
    cameraDist: 8.6,
    cameraHeight: 2.45,
    firstPersonEye: { x: 0.42, y: 1.48, z: -0.2 },
    maxHealth: 180,
    engineTone: 'rumble',
    physics: {
      mass: 2050,
      maxForwardSpeed: 22.0, // ~79 km/h
      maxReverseSpeed: -6.0,
      acceleration: 8.6,
      braking: 17.5,
      handbrakeDecel: 9.2,
      coastDrag: 1.8,
      steeringRate: 1.5,
      turnSpeedFalloff: 32,
      leanAngle: -0.075,
      isTwoWheeler: false,
      gearCount: 5,
      grip: 0.94,
    },
    defaultColors: ['#1f2124', '#ece8df', '#5c2622', '#2d3b32', '#3d4550'],
  },

  jeep: {
    category: 'jeep',
    displayName: 'Patrol Jeep',
    length: 4.05,
    width: 1.76,
    height: 1.86,
    wheelRadius: 0.4,
    wheelBase: 2.45,
    colliderHalfExtents: [0.88, 0.9, 2.0],
    driverSeatOffset: { x: 0.4, y: 0.36, z: 0.05 },
    cameraDist: 7.8,
    cameraHeight: 2.35,
    firstPersonEye: { x: 0.38, y: 1.45, z: 0.02 },
    maxHealth: 165,
    engineTone: 'diesel',
    physics: {
      mass: 1620,
      maxForwardSpeed: 19.0, // ~68 km/h
      maxReverseSpeed: -5.8,
      acceleration: 9.4,
      braking: 16.5,
      handbrakeDecel: 9.0,
      coastDrag: 2.0,
      steeringRate: 1.78,
      turnSpeedFalloff: 29,
      leanAngle: -0.08,
      isTwoWheeler: false,
      gearCount: 4,
      grip: 0.95,
    },
    defaultColors: ['#8c7548', '#48543d', '#8e2d26', '#2e3a42'],
  },

  pickup: {
    category: 'pickup',
    displayName: 'Cargo Pickup',
    length: 4.85,
    width: 1.86,
    height: 1.82,
    wheelRadius: 0.4,
    wheelBase: 2.95,
    colliderHalfExtents: [0.93, 0.88, 2.4],
    driverSeatOffset: { x: 0.4, y: 0.34, z: -0.58 },
    cameraDist: 8.8,
    cameraHeight: 2.4,
    firstPersonEye: { x: 0.38, y: 1.42, z: -0.6 },
    maxHealth: 170,
    engineTone: 'diesel',
    physics: {
      mass: 1920,
      maxForwardSpeed: 18.0, // ~65 km/h
      maxReverseSpeed: -5.2,
      acceleration: 7.6,
      braking: 15.0,
      handbrakeDecel: 8.2,
      coastDrag: 1.9,
      steeringRate: 1.42,
      turnSpeedFalloff: 30,
      leanAngle: -0.07,
      isTwoWheeler: false,
      gearCount: 5,
      grip: 0.9,
    },
    defaultColors: ['#d9cfb8', '#3c5e78', '#8f5534', '#586952', '#7a332a'],
  },

  truck: {
    category: 'truck',
    displayName: 'Commercial Truck',
    length: 7.4,
    width: 2.38,
    height: 3.1,
    wheelRadius: 0.52,
    wheelBase: 4.65,
    colliderHalfExtents: [1.18, 1.45, 3.65],
    driverSeatOffset: { x: 0.58, y: 1.05, z: -2.25 },
    cameraDist: 12.2,
    cameraHeight: 3.9,
    firstPersonEye: { x: 0.55, y: 2.25, z: -2.35 },
    maxHealth: 280,
    engineTone: 'heavy',
    physics: {
      mass: 6800,
      maxForwardSpeed: 14.5, // ~52 km/h
      maxReverseSpeed: -3.8,
      acceleration: 4.4,
      braking: 10.5,
      handbrakeDecel: 6.0,
      coastDrag: 1.35,
      steeringRate: 1.05,
      turnSpeedFalloff: 26,
      leanAngle: -0.04,
      isTwoWheeler: false,
      gearCount: 6,
      grip: 0.85,
    },
    defaultColors: ['#b55e2c', '#2e5973', '#496349', '#8c3329'],
  },
};

export const VEHICLE_CATEGORIES = Object.keys(VEHICLE_SPECS) as VehicleCategory[];

/**
 * Compute realistic gear readout string for any vehicle category.
 */
export function computeGearLabel(category: VehicleCategory, signedSpeed: number): string {
  const spec = VEHICLE_SPECS[category];
  if (signedSpeed < -0.35) return 'R';
  const abs = Math.abs(signedSpeed);
  if (abs < 0.55) return 'N';
  if (spec.physics.gearCount === 1) return 'D';
  const ratio = abs / spec.physics.maxForwardSpeed;
  const g = Math.max(1, Math.min(spec.physics.gearCount, Math.ceil(ratio * spec.physics.gearCount)));
  return String(g);
}

/**
 * Parked & drivable open-world fleet across ALL 8 districts (26 distinct vehicles).
 * Preserves `hero_motorcycle` at INITIAL_BIKE_SPAWN so Mission 1 & Save v1->v2 migration remain seamless.
 */
export const INITIAL_FLEET_VEHICLES: FleetVehicleSpawnDef[] = [
  ...parkingBays.map(([x,z,ew,districtId],i):FleetVehicleSpawnDef=>{
    const special=i===4?'loader':i===5?'tanker':i===7||i===13?'cargo':'';
    const category=special?'truck':(['motorcycle','auto','scooter','sedan','jeep','suv','pickup'] as const)[i%7];
    return {id:'extra_'+(special||category)+'_'+i,districtId,category,
      label:special==='loader'?'Vindhya Backhoe Loader':special==='tanker'?'Ganga Water Tanker':VEHICLE_SPECS[category].displayName,
      color:special==='loader'?'#eda926':special==='tanker'?'#208994':['#9e3025','#216659','#cabb96','#374c67','#553b48'][i%5],
      position:{x,y:0,z},yaw:ew?Math.PI/2:0};
  }),
  // ---- DISTRICT 1: MAIN CHOWK & BAZAAR ----
  {
    id: 'hero_motorcycle',
    label: 'Hero Cruiser',
    category: 'motorcycle',
    districtId: 'main_chowk',
    color: '#8f241f',
    accentColor: '#d9a441',
    position: { ...INITIAL_BIKE_SPAWN.pos },
    yaw: INITIAL_BIKE_SPAWN.yaw,
    playerOwned: true,
  },
  ...[
    [-51.4,-14], [-51.4,-17], [75.6,-19], [75.6,-22], [29,-63.5],
    [-106,59.4], [-135,59.4], [-204,97.5], [-285,169.5], [-338,-159.5],
    [66,90.7], [129,90.7], [208,156.7], [254,285.7], [333,329.7],
    [-152,334.5], [124,-104.3], [-198,-372.5], [314,-434.3], [85,458.7],
  ].map(([x, z], i): FleetVehicleSpawnDef => ({
    id: 'gali_bike_' + i, label: ['Vindhya Tourer','Ganga Scrambler','Street Cruiser'][i%3], category: 'motorcycle',
    districtId: getDistrictAt(x, z), position: { x, y: 0, z },
    yaw: (i < 4 ? 0 : Math.PI / 2) + (i % 2 ? 0.12 : -0.14),
    color: ['#842a23','#21455c','#303238','#485c43','#b76528'][i % 5],
    accentColor: '#b7aca0',
  })),
  {
    id: 'veh_chowk_scooter_1',
    label: 'Bazaar Scooter',
    category: 'scooter',
    districtId: 'main_chowk',
    color: '#3f6e80',
    position: { x: -13.4, y: 0, z: -7.2 },
    yaw: 0.15,
  },
  {
    id: 'veh_chowk_auto_1',
    label: 'Chowk Auto',
    category: 'auto',
    districtId: 'main_chowk',
    color: '#2e5c3e',
    accentColor: '#d9a441',
    variant: 'taxi',
    position: { x: 26.8, y: 0, z: 7.4 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'veh_chowk_police_jeep',
    label: 'Thana Jeep',
    category: 'jeep',
    districtId: 'main_chowk',
    color: '#8c7548',
    variant: 'police',
    position: { x: 38.0, y: 0, z: 14.5 },
    yaw: Math.PI,
  },
  {
    id: 'veh_chowk_haveli_suv',
    label: 'Tripathi SUV',
    category: 'suv',
    districtId: 'main_chowk',
    color: '#ece8df',
    position: { x: 48.0, y: 0, z: -17.5 },
    yaw: Math.PI,
  },
  {
    id: 'veh_chowk_sedan_1',
    label: 'Market Sedan',
    category: 'sedan',
    districtId: 'main_chowk',
    color: '#7c2b26',
    position: { x: -24.5, y: 0, z: 7.2 },
    yaw: Math.PI * 0.5,
  },

  // ---- DISTRICT 2: OLD RESIDENTIAL MOHALLA ----
  {
    id: 'veh_mohalla_scooter_1',
    label: 'Lane Scooter',
    category: 'scooter',
    districtId: 'residential_mohalla',
    color: '#d9cfc0',
    position: { x: -236, y: 0, z: 58 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'veh_mohalla_sedan_1',
    label: 'Mohalla Sedan',
    category: 'sedan',
    districtId: 'residential_mohalla',
    color: '#32485c',
    position: { x: -214, y: 0, z: 68 },
    yaw: 0,
  },
  {
    id: 'veh_mohalla_suv_1',
    label: 'Family SUV',
    category: 'suv',
    districtId: 'residential_mohalla',
    color: '#2d3b32',
    position: { x: -190, y: 0, z: 18 },
    yaw: Math.PI * 0.5,
  },
  {
    id: 'veh_mohalla_auto_1',
    label: 'Mohalla Auto',
    category: 'auto',
    districtId: 'residential_mohalla',
    color: '#2e5c3e',
    accentColor: '#d9a441',
    variant: 'taxi',
    position: { x: -192, y: 0, z: 122 },
    yaw: Math.PI * 0.5,
  },

  // ---- DISTRICT 3: TRIPATHI ESTATE & GROUNDS ----
  {
    id: 'veh_estate_suv_black',
    label: 'Estate Black SUV',
    category: 'suv',
    districtId: 'tripathi_estate',
    color: '#1f2124',
    position: { x: 249, y: 0, z: -216 },
    yaw: Math.PI,
  },
  {
    id: 'veh_estate_suv_white',
    label: 'Estate Convoy SUV',
    category: 'suv',
    districtId: 'tripathi_estate',
    color: '#ece8df',
    position: { x: 230, y: 0, z: -216 },
    yaw: Math.PI,
  },
  {
    id: 'veh_estate_sedan',
    label: 'Estate Sedan',
    category: 'sedan',
    districtId: 'tripathi_estate',
    color: '#e5e0d5',
    position: { x: 262, y: 0, z: -222 },
    yaw: -Math.PI * 0.5,
  },

  // ---- DISTRICT 4: THANA & ADMINISTRATIVE DISTRICT ----
  {
    id: 'veh_admin_jeep_1',
    label: 'District Police Jeep',
    category: 'jeep',
    districtId: 'admin_thana',
    color: '#8c7548',
    variant: 'police',
    position: { x: 228, y: 0, z: 221 },
    yaw: Math.PI,
  },
  {
    id: 'veh_admin_jeep_2',
    label: 'Patrol Jeep',
    category: 'jeep',
    districtId: 'admin_thana',
    color: '#8c7548',
    variant: 'police',
    position: { x: 252, y: 0, z: 221 },
    yaw: Math.PI,
  },
  {
    id: 'veh_admin_sedan',
    label: 'Officer Sedan',
    category: 'sedan',
    districtId: 'admin_thana',
    color: '#e5e0d5',
    position: { x: 264, y: 0, z: 236 },
    yaw: -Math.PI * 0.5,
  },

  // ---- DISTRICT 5: INDUSTRIAL YARDS & GODOWNS ----
  {
    id: 'veh_ind_truck_1',
    label: 'Godown Cargo Truck',
    category: 'truck',
    districtId: 'industrial_yards',
    color: '#b55e2c',
    variant: 'cargo',
    position: { x: 320, y: 0, z: -12 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'veh_ind_truck_2',
    label: 'Highway Freight Truck',
    category: 'truck',
    districtId: 'industrial_yards',
    color: '#2e5973',
    variant: 'cargo',
    position: { x: 356, y: 0, z: -10 },
    yaw: Math.PI * 0.5,
  },
  {
    id: 'veh_ind_pickup_1',
    label: 'Yard Pickup',
    category: 'pickup',
    districtId: 'industrial_yards',
    color: '#8f5534',
    position: { x: 286, y: 0, z: 12 },
    yaw: 0,
  },

  // ---- DISTRICT 6: PURVANCHAL HIGHWAY & DHABAS ----
  {
    id: 'veh_hwy_truck_1',
    label: 'Dhaba Freight Truck',
    category: 'truck',
    districtId: 'highway_corridor',
    color: '#496349',
    variant: 'cargo',
    position: { x: -122, y: 0, z: 378 },
    yaw: Math.PI * 0.5,
  },
  {
    id: 'veh_hwy_pickup_1',
    label: 'Garage Pickup',
    category: 'pickup',
    districtId: 'highway_corridor',
    color: '#3c5e78',
    position: { x: -236, y: 0, z: 378 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'veh_hwy_auto_1',
    label: 'Highway Auto',
    category: 'auto',
    districtId: 'highway_corridor',
    color: '#2e5c3e',
    accentColor: '#d9a441',
    variant: 'taxi',
    position: { x: -162, y: 0, z: 380 },
    yaw: Math.PI * 0.5,
  },
  {
    id: 'veh_hwy_motorcycle_1',
    label: 'Traveller Bike',
    category: 'motorcycle',
    districtId: 'highway_corridor',
    color: '#2b3847',
    accentColor: '#d9a441',
    position: { x: -146, y: 0, z: 378 },
    yaw: 0,
  },

  // ---- DISTRICT 7: RURAL VILLAGES & FARMLAND ----
  {
    id: 'veh_rural_pickup_1',
    label: 'Farm Pickup',
    category: 'pickup',
    districtId: 'rural_farmland',
    color: '#d9cfb8',
    position: { x: -226, y: 0, z: -286 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'veh_rural_jeep_1',
    label: 'Village Jeep',
    category: 'jeep',
    districtId: 'rural_farmland',
    color: '#48543d',
    position: { x: -206, y: 0, z: -272 },
    yaw: 0.4,
  },
  {
    id: 'veh_rural_scooter_1',
    label: 'Gram Scooter',
    category: 'scooter',
    districtId: 'rural_farmland',
    color: '#9c3a32',
    position: { x: -238, y: 0, z: -270 },
    yaw: Math.PI * 0.3,
  },

  // ---- DISTRICT 8: RIVERFRONT OUTSKIRTS ----
  {
    id: 'veh_river_pickup_1',
    label: 'Ghat Pickup',
    category: 'pickup',
    districtId: 'riverfront_outskirts',
    color: '#586952',
    position: { x: 326, y: 0, z: -518 },
    yaw: -Math.PI * 0.5,
  },
  {
    id: 'veh_river_motorcycle_1',
    label: 'Ghat Cruiser',
    category: 'motorcycle',
    districtId: 'riverfront_outskirts',
    color: '#3a3430',
    accentColor: '#c8372d',
    position: { x: 308, y: 0, z: -519 },
    yaw: 0.1,
  },
];

/**
 * Returns a fresh dictionary of all parked fleet vehicles keyed by ID.
 * Optional savedOverrides patch positions, yaw, health, fuel, color, or label.
 */
export function createInitialFleetMap(
  savedOverrides?: Record<
    string,
    {
      pos: { x: number; y: number; z: number };
      yaw: number;
      health: number;
      fuel: number;
      category?: VehicleCategory;
      color?: string;
      label?: string;
    }
  >,
  drivenId?:string|null,
): Record<
  string,
  {
    id: string;
    label: string;
    category: VehicleCategory;
    color: string;
    accentColor?: string;
    variant?: 'standard' | 'police' | 'cargo' | 'taxi';
    x: number;
    y: number;
    z: number;
    yaw: number;
    health: number;
    fuel: number;
    speed: number;
    visible: boolean;
  }
> {
  const map: Record<
    string,
    {
      id: string;
      label: string;
      category: VehicleCategory;
      color: string;
      accentColor?: string;
      variant?: 'standard' | 'police' | 'cargo' | 'taxi';
      x: number;
      y: number;
      z: number;
      yaw: number;
      health: number;
      fuel: number;
      speed: number;
      visible: boolean;
    }
  > = {};

  for (const def of INITIAL_FLEET_VEHICLES) {
    const ov = savedOverrides?.[def.id];
    const cat = ov?.category && VEHICLE_SPECS[ov.category] ? ov.category : def.category;
    const maxHp = VEHICLE_SPECS[cat].maxHealth;
    map[def.id] = {
      id: def.id,
      label: ov?.label ?? def.label,
      category: cat,
      color: ov?.color ?? def.color,
      accentColor: def.accentColor,
      variant: def.variant,
      x: ov ? ov.pos.x : def.position.x,
      y: ov ? ov.pos.y : def.position.y,
      z: ov ? ov.pos.z : def.position.z,
      yaw: ov ? ov.yaw : def.yaw,
      health: ov ? Math.max(0, Math.min(maxHp, ov.health)) : maxHp,
      fuel: ov ? Math.max(0, Math.min(100, ov.fuel)) : 100,
      speed: 0,
      visible: true,
    };
  }
  // Claimed traffic and police vehicles have no initial parking definition.
  for (const [id, saved] of Object.entries(savedOverrides ?? {})) {
    const category = saved.category;
    if (id in map || !category || !Object.hasOwn(VEHICLE_SPECS, category) ||
        ![saved.pos?.x, saved.pos?.y, saved.pos?.z, saved.yaw, saved.health, saved.fuel].every(Number.isFinite)) continue;
    const spec = VEHICLE_SPECS[category];
    map[id] = {
      id, category, label: saved.label ?? spec.displayName, color: saved.color ?? '#454a54',
      ...saved.pos, yaw: saved.yaw, speed: 0, visible: true,
      health: Math.max(0, Math.min(spec.maxHealth, saved.health)),
      fuel: Math.max(0, Math.min(100, saved.fuel)),
    };
  }
  // Recover parked saves on the tea-stall carriageway into separate kerb spaces.
  const fleet=Object.values(map);
  for(const v of fleet){
    if(v.id===drivenId)continue;
    if((v.category==='truck'||v.category==='pickup') && Math.abs(v.x)<60 && Math.abs(v.z)<60){
      // Keep recovered freight outside the bazaar even for claimed traffic.
      for(let i=0;i<=fleet.length;i++){
        const x=320+(i%6)*12,z=-12-Math.floor(i/6)*5;
        if(fleet.some(other=>other!==v && Math.abs(other.x-x)<10 && Math.abs(other.z-z)<4))continue;
        Object.assign(v,{x,y:0,z,yaw:-Math.PI/2});
        break;
      }
      continue;
    }
    if(v.x < -32 || v.x > 28 || Math.abs(v.z)>6)continue;
    for(let i=0;i<24;i++){
      const x=-8-9*Math.floor(i/2), z=i%2?7.65:-7.65;
      if(fleet.some(other=>other!==v && Math.abs(other.x-x)<8 && Math.abs(other.z-z)<3))continue;
      Object.assign(v,{x,y:0,z,yaw:Math.PI/2});
      break;
    }
  }
  return map;
}

