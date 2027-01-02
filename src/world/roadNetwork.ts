import {onRegionalBridge} from './transit';
import type { DistrictId, Vec3 } from '../types/game';


export type RoadTier = 'highway' | 'arterial' | 'secondary' | 'lane';

export interface RoadLineDef {
  id: string;
  label: string;
  tier: RoadTier;
  orientation: 'ew' | 'ns';
  /** Fixed coordinate (z for 'ew', x for 'ns') */
  coord: number;
  /** Start and end coordinate along the road axis */
  from: number;
  to: number;
  width: number;
  hasMedian?: boolean;
  /** Sections that sit on a raised bridge deck over water */
  bridgeSpan?: { from: number; to: number };
}

export interface JunctionDef {
  id: string;
  x: number;
  z: number;
  sizeX: number;
  sizeZ: number;
  hasSignal: boolean;
  label?: string;
}

export interface RoadSignDef {
  id: string;
  x: number;
  z: number;
  yaw: number;
  title: string;
  subtitle: string;
}

export interface WaterBodyDef {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  kind: 'river' | 'pond';
}

/**
 * Single source of truth for the coherent 1.2 km × 1.2 km Purvanchal road network.
 * Connects all eight districts across chunk boundaries with physical drivable surfaces,
 * intersections, traffic signals, signage, and river bridges.
 */
function neighborhoodStreets(): RoadLineDef[] {
  const streets: RoadLineDef[] = [];
  function add(label: string, orientation: 'ew' | 'ns', coord: number, from: number, to: number, width = 4.6) {
    streets.push({ id: 'gali_' + orientation + '_' + coord + '_' + from, label, tier: 'lane', orientation, coord, from, to, width });
  }
  // Short blocks and staggered T-junctions in the old town. Leave the
  // hand-built chowk, river channel, village pond and gated estate clear.
  for (const z of [-435, -376, -268, -163, -93, -53, 56, 94, 166, 265, 331, 442]) {
    const inner = Math.abs(z) < 80;
    add('Mohalla Gali', 'ew', z, -558, inner ? -64 : 18, inner ? 3.8 : 4.8);
  }
  for (const [x, start, end] of [
    [-414,-512,-300],[-272,-435,-163],[-398,-268,128],[-313,-163,210],
    [-236,-93,166],[-120,-300,56],[-64,-163,128],[-88,94,331],
    [-372,166,492],[-252,210,442],[-35,265,492],
  ]) add('Neem Gali', 'ns', x, start, end, 4.1);
  for (const z of [-438,-334,-180,-108,87,153,282,326,455]) {
    add('Kacheri Lane', 'ew', z, 18, 554, 5.2);
  }
  for (const [x, start, end] of [
    [98,-512,-180],[164,-334,87],[268,-180,210],[354,-438,-108],
    [451,-300,153],[90,0,282],[140,153,390],[269,282,492],[412,87,455],
  ]) add('Bazaar Link', 'ns', x, start, end);
  add('Chai Gali','ew',-67,-64,554,4);
  add('Mandir Gali','ns',-48,-67,0,4);
  add('Katra Gali','ns',79,-108,0,4);
  add('Weavers Lane','ns',-558,-467,442,3.9);
  add('Factory Lane','ns',554,-467,455,4.4);
  add('Ghat Gali','ew',-467,-558,554,4.2);
  add('South Colony','ew',536,-558,554,4.6);
  for (const x of [-558,-252,140,554]) add('South Link','ns',x,x < 0 ? 442 : 455,536,4);
  return streets;
}

export const ROAD_LINES: RoadLineDef[] = [
  {id:'airport_link',label:'Airport Road',tier:'lane',orientation:'ew',coord:0,from:576,to:600,width:12},
  {id:'south_station_link',label:'Station Road',tier:'lane',orientation:'ns',coord:-42,from:492,to:600,width:10},
  // Primary East-West Multi-Lane City Spine: Outer West <-> Mohalla <-> Main Chowk <-> Industrial <-> Outer East
  {
    id: 'ew_main_spine',
    label: 'Mirzapur Main Road',
    tier: 'arterial',
    orientation: 'ew',
    coord: 0,
    from: -576,
    to: 576,
    width: 12.0,
  },
  // Primary North-South Multi-Lane Chowk Artery: Riverfront <-> Rural Farmland <-> Main Chowk <-> Highway <-> South Bypass
  {
    id: 'ns_chowk_artery',
    label: 'Chowk Bazaar Marg',
    tier: 'arterial',
    orientation: 'ns',
    coord: 18,
    from: -518,
    to: 500,
    width: 10.8,
  },
  // Purvanchal Highway: Full East-West 4-lane divided highway serving dhabas, pump & garage
  {
    id: 'ew_purvanchal_highway',
    label: 'Purvanchal Highway',
    tier: 'highway',
    orientation: 'ew',
    coord: 390,
    from: -584,
    to: 584,
    width: 15.6,
    hasMedian: true,
  },
  // Northern Connecting Arterial: Rural Villages <-> Tripathi Estate <-> Outer East
  {
    id: 'ew_north_rural',
    label: 'Katra Gram Marg',
    tier: 'secondary',
    orientation: 'ew',
    coord: -300,
    from: -560,
    to: 560,
    width: 10.4,
  },
  // East Industrial & Riverfront Arterial: Riverfront Bridge <-> Tripathi Estate <-> Industrial <-> Thana <-> Highway
  {
    id: 'ns_east_connector',
    label: 'Estate Industrial Road',
    tier: 'arterial',
    orientation: 'ns',
    coord: 300,
    from: -592,
    to: 500,
    width: 11.8,
    hasMedian: true,
    bridgeSpan: { from: -582, to: -528 },
  },
  // West Mohalla & Village Arterial: Rural Bridge <-> Farmland <-> Mohalla <-> Highway
  {
    id: 'ns_west_connector',
    label: 'Mohalla Link Road',
    tier: 'arterial',
    orientation: 'ns',
    coord: -180,
    from: -592,
    to: 500,
    width: 10.8,
    bridgeSpan: { from: -582, to: -528 },
  },
  // Outer West Ring Road: Connects Farmland <-> Mohalla <-> Admin Crossroad <-> Highway <-> South Bypass
  {
    id: 'ns_outer_west',
    label: 'West Ring Bypass',
    tier: 'arterial',
    orientation: 'ns',
    coord: -460,
    from: -518,
    to: 500,
    width: 10.6,
  },
  // Outer East Ring Road: Connects Riverfront <-> Estate <-> Industrial <-> Thana <-> Highway <-> South Bypass
  {
    id: 'ns_outer_east',
    label: 'East Ring Bypass',
    tier: 'arterial',
    orientation: 'ns',
    coord: 480,
    from: -518,
    to: 500,
    width: 11.2,
  },
  // Cross-District Civil Lines Road linking West Ring <-> Mohalla <-> Chowk Artery <-> Thana <-> East Ring
  {
    id: 'ew_admin_road',
    label: 'Civil Lines Road',
    tier: 'secondary',
    orientation: 'ew',
    coord: 210,
    from: -460,
    to: 480,
    width: 10.2,
  },
  // Southern Ring Bypass connecting West Ring <-> Highway South <-> East Ring
  {
    id: 'ew_south_bypass',
    label: 'Purvanchal Ring South',
    tier: 'secondary',
    orientation: 'ew',
    coord: 492,
    from: -460,
    to: 480,
    width: 10.2,
  },
  // Riverbank Access Road running south of the Ganga channel
  {
    id: 'ew_riverbank',
    label: 'Ganga Ghat Road',
    tier: 'secondary',
    orientation: 'ew',
    coord: -512,
    from: -460,
    to: 540,
    width: 9.8,
  },
  // Residential Mohalla internal connecting avenue
  {
    id: 'ew_mohalla_lane',
    label: 'Old Mohalla Marg',
    tier: 'secondary',
    orientation: 'ew',
    coord: 128,
    from: -460,
    to: 18,
    width: 9.0,
  },
  {id:'ghat_turn',label:'Ghat Approach',orientation:'ns',tier:'secondary',coord:540,from:-512,to:-460,width:8},
  {id:'ghat_market',label:'Kashi Marg',orientation:'ew',tier:'secondary',coord:-460,from:540,to:769,width:8},
  ...neighborhoodStreets(),
  // Connect both bridgeheads inside the final streamed row. Keep the apron
  // between the river edge and the rural plots outside the bends.
  {id:'north_bank_link',label:'Uttar Tat Marg',orientation:'ew',tier:'secondary',coord:-592,from:-185.4,to:305.9,width:7.6},
];

export const WATER_BODIES: WaterBodyDef[] = [
  {
    id: 'ganga_river',
    label: 'Ganga River',
    x: 0,
    z: -556,
    width: 3600,
    depth: 56,
    kind: 'river',
  },
  {
    id: 'western_channel',
    label: 'Ganga West Branch',
    x: -578, z: -430, width: 22, depth: 208, kind: 'river',
  },
  {
    id: 'rural_pond_west',
    label: 'Village Talab',
    x: -340,
    z: -215,
    width: 58,
    depth: 42,
    kind: 'pond',
  },
  {
    id: 'estate_pond',
    label: 'Orchard Pond',
    x: 410,
    z: -200,
    width: 36,
    depth: 28,
    kind: 'pond',
  },
];

export const ROAD_JUNCTIONS: JunctionDef[] = [
  // Central Spine (z = 0)
  { id: 'j_outer_west_main', x: -460, z: 0, sizeX: 11.4, sizeZ: 12.8, hasSignal: false, label: 'West Ring Crossing' },
  { id: 'j_mohalla_main', x: -180, z: 0, sizeX: 11.6, sizeZ: 12.8, hasSignal: true, label: 'Mohalla Crossing' },
  { id: 'j_chowk_center', x: 18, z: 0, sizeX: 11.8, sizeZ: 12.8, hasSignal: true, label: 'Main Chowk' },
  { id: 'j_industrial_main', x: 300, z: 0, sizeX: 12.6, sizeZ: 12.8, hasSignal: true, label: 'Industrial Crossing' },
  { id: 'j_outer_east_main', x: 480, z: 0, sizeX: 12.0, sizeZ: 12.8, hasSignal: false, label: 'East Ring Crossing' },

  // Purvanchal Highway (z = 390)
  { id: 'j_highway_outer_w', x: -460, z: 390, sizeX: 11.4, sizeZ: 16.4, hasSignal: false, label: 'West Highway Entry' },
  { id: 'j_highway_west', x: -180, z: 390, sizeX: 11.6, sizeZ: 16.4, hasSignal: true, label: 'Dhaba Junction' },
  { id: 'j_highway_center', x: 18, z: 390, sizeX: 11.8, sizeZ: 16.4, hasSignal: true, label: 'Highway Chowk' },
  { id: 'j_highway_east', x: 300, z: 390, sizeX: 12.6, sizeZ: 16.4, hasSignal: true, label: 'Bypass East' },
  { id: 'j_highway_outer_e', x: 480, z: 390, sizeX: 12.0, sizeZ: 16.4, hasSignal: false, label: 'East Highway Entry' },

  // Northern Connecting Road (z = -300)
  { id: 'j_north_outer_w', x: -460, z: -300, sizeX: 11.4, sizeZ: 11.2, hasSignal: false },
  { id: 'j_north_west', x: -180, z: -300, sizeX: 11.6, sizeZ: 11.2, hasSignal: false },
  { id: 'j_north_center', x: 18, z: -300, sizeX: 11.6, sizeZ: 11.2, hasSignal: false },
  { id: 'j_north_east', x: 300, z: -300, sizeX: 12.6, sizeZ: 11.2, hasSignal: false, label: 'Estate Turn' },
  { id: 'j_north_outer_e', x: 480, z: -300, sizeX: 12.0, sizeZ: 11.2, hasSignal: false },

  // Civil Lines / Admin Road (z = 210)
  { id: 'j_admin_outer_w', x: -460, z: 210, sizeX: 11.4, sizeZ: 11.0, hasSignal: false },
  { id: 'j_admin_mohalla', x: -180, z: 210, sizeX: 11.6, sizeZ: 11.0, hasSignal: false },
  { id: 'j_admin_west', x: 18, z: 210, sizeX: 11.6, sizeZ: 11.0, hasSignal: false },
  { id: 'j_admin_east', x: 300, z: 210, sizeX: 12.6, sizeZ: 11.0, hasSignal: true, label: 'Thana Square' },
  { id: 'j_admin_outer_e', x: 480, z: 210, sizeX: 12.0, sizeZ: 11.0, hasSignal: false },

  // Old Mohalla Marg (z = 128)
  { id: 'j_mohalla_lane_ow', x: -460, z: 128, sizeX: 11.4, sizeZ: 9.8, hasSignal: false },
  { id: 'j_mohalla_lane_w', x: -180, z: 128, sizeX: 11.6, sizeZ: 9.8, hasSignal: false },
  { id: 'j_mohalla_lane_c', x: 18, z: 128, sizeX: 11.6, sizeZ: 9.8, hasSignal: false },

  // Southern Ring Bypass (z = 492)
  { id: 'j_south_outer_w', x: -460, z: 492, sizeX: 11.4, sizeZ: 11.0, hasSignal: false },
  { id: 'j_south_west', x: -180, z: 492, sizeX: 11.6, sizeZ: 11.0, hasSignal: false },
  { id: 'j_south_center', x: 18, z: 492, sizeX: 11.6, sizeZ: 11.0, hasSignal: false },
  { id: 'j_south_east', x: 300, z: 492, sizeX: 12.6, sizeZ: 11.0, hasSignal: false },
  { id: 'j_south_outer_e', x: 480, z: 492, sizeX: 12.0, sizeZ: 11.0, hasSignal: false },

  // Ganga Ghat Road (z = -512)
  { id: 'j_river_outer_w', x: -460, z: -512, sizeX: 11.4, sizeZ: 10.6, hasSignal: false },
  { id: 'j_river_west', x: -180, z: -512, sizeX: 11.6, sizeZ: 10.6, hasSignal: false, label: 'Rural Bridge South' },
  { id: 'j_river_center', x: 18, z: -512, sizeX: 11.6, sizeZ: 10.6, hasSignal: false },
  { id: 'j_river_east', x: 300, z: -512, sizeX: 12.6, sizeZ: 10.6, hasSignal: false, label: 'Ghat Bridge South' },
  { id: 'j_river_outer_e', x: 480, z: -512, sizeX: 12.0, sizeZ: 10.6, hasSignal: false },
];

export const ROAD_SIGNS: RoadSignDef[] = [
  { id: 'sgn_east', x: 30, z: -9.5, yaw: Math.PI, title: 'Industrial ->', subtitle: 'Tripathi Estate' },
  { id: 'sgn_west', x: -168, z: -9.5, yaw: Math.PI, title: '<- Mohalla', subtitle: 'Highway South' },
  { id: 'sgn_hwy_w', x: -168, z: 379, yaw: Math.PI, title: 'NH Highway', subtitle: 'Dhaba · Garage' },
  { id: 'sgn_hwy_c', x: 30, z: 379, yaw: Math.PI, title: 'Petrol Pump ->', subtitle: 'Town North ^' },
  { id: 'sgn_admin', x: 286, z: 201, yaw: Math.PI, title: 'Police HQ', subtitle: 'Civil Lines' },
  { id: 'sgn_estate', x: 286, z: -290, yaw: Math.PI, title: 'Tripathi Estate', subtitle: 'Ganga Ghat ^' },
  { id: 'sgn_ind', x: 286, z: -11, yaw: Math.PI, title: 'Godown Sector', subtitle: 'Heavy Vehicles' },
  { id: 'sgn_rural', x: -168, z: -290, yaw: Math.PI, title: 'Gram Bazaar', subtitle: 'River Bridge ^' },
  { id: 'sgn_outer_w', x: -448, z: -9.5, yaw: Math.PI, title: 'West Bypass', subtitle: 'Farmland · Highway' },
  { id: 'sgn_outer_e', x: 468, z: -9.5, yaw: Math.PI, title: 'East Bypass', subtitle: 'Estate · Riverfront' },
];

export function isPointOnRoad(x: number, z: number, pad = 4): boolean {
  for (let i = 0; i < ROAD_LINES.length; i++) {
    const r = ROAD_LINES[i];
    if (r.orientation === 'ew') {
      if (x >= r.from - pad && x <= r.to + pad && Math.abs(z - r.coord) <= r.width * 0.5 + pad) {
        return true;
      }
    } else {
      if (z >= r.from - pad && z <= r.to + pad && Math.abs(x - r.coord) <= r.width * 0.5 + pad) {
        return true;
      }
    }
  }
  return false;
}

export function isPointInWater(x: number, z: number, pad = 4): boolean {
  if(onRegionalBridge(x,z))return false;
  for (let i = 0; i < WATER_BODIES.length; i++) {
    const w = WATER_BODIES[i];
    if (
      Math.abs(x - w.x) <= w.width * 0.5 + pad &&
      Math.abs(z - w.z) <= w.depth * 0.5 + pad
    ) {
      return true;
    }
  }
  return false;
}

export function isPointInsideDistrictBounds(districtId: DistrictId, pos: Vec3): boolean {
  if (districtId === 'riverfront_outskirts') {
    return pos.z <= -480 && pos.x >= 120;
  }
  return true;
}

/**
 * Computes clipped road strip segments intersecting a chunk rectangle [minX..maxX, minZ..maxZ].
 * Uses the shared tile edge as the exact end of each strip,
 * while skipping TownWorld's handcrafted central main/cross roads to prevent double surfaces.
 */
export function getRoadStripsForChunk(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): Array<{
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  orientation: 'ew' | 'ns';
  tier: RoadTier;
  isBridge: boolean;
  hasMedian: boolean;
}> {
  const strips: Array<{
    id: string;
    x: number;
    z: number;
    width: number;
    depth: number;
    orientation: 'ew' | 'ns';
    tier: RoadTier;
    isBridge: boolean;
    hasMedian: boolean;
  }> = [];


  for (let i = 0; i < ROAD_LINES.length; i++) {
    const r = ROAD_LINES[i];
    if (r.orientation === 'ew') {
      if (r.coord < minZ || r.coord >= maxZ) continue;
      const sx0 = Math.max(minX, r.from);
      const sx1 = Math.min(maxX, r.to);
      if (sx1 - sx0 <= 0.5) continue;

      // Avoid double-rendering on top of TownWorld's central road (-73..+73 at z=0)
      if (r.id === 'ew_main_spine' && sx0 < 73 && sx1 > -73) {
        if (sx0 < -73) {
          strips.push({
            id: `${r.id}_${minX}_l`,
            x: (sx0 + -73) * 0.5,
            z: r.coord,
            width: -73 - sx0,
            depth: r.width,
            orientation: 'ew',
            tier: r.tier,
            isBridge: false,
            hasMedian: !!r.hasMedian,
          });
        }
        if (sx1 > 73) {
          strips.push({
            id: `${r.id}_${minX}_r`,
            x: (73 + sx1) * 0.5,
            z: r.coord,
            width: sx1 - 73,
            depth: r.width,
            orientation: 'ew',
            tier: r.tier,
            isBridge: false,
            hasMedian: !!r.hasMedian,
          });
        }
        continue;
      }

      strips.push({
        id: `${r.id}_${minX}_${minZ}`,
        x: (sx0 + sx1) * 0.5,
        z: r.coord,
        width: sx1 - sx0,
        depth: r.width,
        orientation: 'ew',
        tier: r.tier,
        isBridge: false,
        hasMedian: !!r.hasMedian,
      });
    } else {
      if (r.coord < minX || r.coord >= maxX) continue;
      const sz0 = Math.max(minZ, r.from);
      const sz1 = Math.min(maxZ, r.to);
      if (sz1 - sz0 <= 0.5) continue;

      // Avoid double-rendering on top of TownWorld's central cross road (-56..+52 at x=18)
      if (r.id === 'ns_chowk_artery' && sz0 < 52 && sz1 > -56) {
        if (sz0 < -56) {
          strips.push({
            id: `${r.id}_${minZ}_n`,
            x: r.coord,
            z: (sz0 + -56) * 0.5,
            width: r.width,
            depth: -56 - sz0,
            orientation: 'ns',
            tier: r.tier,
            isBridge: false,
            hasMedian: !!r.hasMedian,
          });
        }
        if (sz1 > 52) {
          strips.push({
            id: `${r.id}_${minZ}_s`,
            x: r.coord,
            z: (52 + sz1) * 0.5,
            width: r.width,
            depth: sz1 - 52,
            orientation: 'ns',
            tier: r.tier,
            isBridge: false,
            hasMedian: !!r.hasMedian,
          });
        }
        continue;
      }

      const isBridge =
        !!r.bridgeSpan && sz0 < r.bridgeSpan.to && sz1 > r.bridgeSpan.from;
      strips.push({
        id: `${r.id}_${minX}_${minZ}`,
        x: r.coord,
        z: (sz0 + sz1) * 0.5,
        width: r.width,
        depth: sz1 - sz0,
        orientation: 'ns',
        tier: r.tier,
        isBridge,
        hasMedian: !!r.hasMedian && !isBridge,
      });
    }
  }

  return strips;
}

/** Signed shore distance, including bridge decks, blended over the first two metres. */
export function immersionAt(x:number,z:number) {
  if(onRegionalBridge(x,z))return 0;
  let water = 0;
  for (const w of WATER_BODIES) {
    let edge = Math.min(w.width/2-Math.abs(x-w.x), w.depth/2-Math.abs(z-w.z));
    if(edge <= 0) continue;
    for(const r of ROAD_LINES) {
      if(r.orientation === 'ns' && z >= r.from && z <= r.to)
        edge = Math.min(edge,Math.abs(x-r.coord)-r.width/2-.45);
      if(r.orientation === 'ew' && x >= r.from && x <= r.to)
        edge = Math.min(edge,Math.abs(z-r.coord)-r.width/2-.45);
    }
    const u=Math.min(1,Math.max(0,edge/2));
    water = Math.max(water,u*u*(3-2*u));
  }
  return water;
}

// Reserve a continuous pedestrian strip ahead of north/south facing shops.
export function awningDepth(b:{x:number;z:number;width:number;depth:number;facesNorth?:boolean}){
  const sign=b.facesNorth?-1:1;
  let projection=1.85;
  const front=b.z+sign*(b.depth/2+.06);
  for(const road of ROAD_LINES){
    const ew=road.orientation==='ew';
    const edge=ew?road.coord-sign*road.width/2:sign>0?road.from:road.to;
    if(ew?(b.x+b.width/2<road.from||b.x-b.width/2>road.to):
      Math.abs(b.x-road.coord)>b.width/2+road.width/2+1.2)continue;
    const gap=sign*(edge-front);
    if(gap>=0)projection=Math.min(projection,gap-(road.tier==='lane'?1.2:2.5));
  }
  return Math.max(0,projection);
}
