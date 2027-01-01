import {airportName,airportPoint,airportYaw,airports,stations,hubs,point,civic} from '../world/transit';
import {venues} from '../world/venues';
import type { DistrictId, Vec3 } from '../types/game';

export type FastTravelIcon =
  | 'chowk'
  | 'home'
  | 'haveli'
  | 'police'
  | 'factory'
  | 'highway'
  | 'farm'
  | 'river';

export interface FastTravelPoint {
  id: string;
  districtId: DistrictId;
  label: string;
  subtitle: string;
  pos: Vec3;
  yaw: number;
  icon: FastTravelIcon;
}

/**
 * Verified open-ground / road-shoulder fast travel anchors spanning all 8 districts.
 * Positioned outside building colliders and water bodies for safe player & vehicle drops.
 */
export const FAST_TRAVEL_POINTS: FastTravelPoint[] = [
  {
    id: 'ft_main_chowk',
    districtId: 'main_chowk',
    label: 'Main Chowk',
    subtitle: 'Tea stall, bazaar shops & crossroads',
    pos: { x: -4.5, y: 0, z: 12.2 },
    yaw: 0.28,
    icon: 'chowk',
  },
  {
    id: 'ft_mohalla',
    districtId: 'residential_mohalla',
    label: 'Old Mohalla',
    subtitle: 'Western lanes & residential courtyards',
    pos: { x: -180, y: 0, z: 22 },
    yaw: -Math.PI * 0.5,
    icon: 'home',
  },
  {
    id: 'ft_tripathi_estate',
    districtId: 'tripathi_estate',
    label: 'Tripathi Estate',
    subtitle: 'Fortified haveli outer drive & orchards',
    pos: { x: 240, y: 0, z: -214 },
    yaw: Math.PI,
    icon: 'haveli',
  },
  {
    id: 'ft_admin_thana',
    districtId: 'admin_thana',
    label: 'Kotwali Thana',
    subtitle: 'District police headquarters & chowki',
    pos: { x: 240, y: 0, z: 222 },
    yaw: 0,
    icon: 'police',
  },
  {
    id: 'ft_industrial',
    districtId: 'industrial_yards',
    label: 'Industrial Yards',
    subtitle: 'Godowns, timber depots & east artery',
    pos: { x: 300, y: 0, z: 0 },
    yaw: -Math.PI * 0.5,
    icon: 'factory',
  },
  {
    id: 'ft_highway',
    districtId: 'highway_corridor',
    label: 'Highway Dhaba',
    subtitle: 'Purvanchal Highway & petrol corridor',
    pos: { x: -180, y: 0, z: 390 },
    yaw: -Math.PI * 0.5,
    icon: 'highway',
  },
  {
    id: 'ft_farmland',
    districtId: 'rural_farmland',
    label: 'Katra Farmland',
    subtitle: 'Mustard fields, kilns & village tracks',
    pos: { x: -180, y: 0, z: -300 },
    yaw: Math.PI * 0.5,
    icon: 'farm',
  },
  {
    id: 'ft_riverfront',
    districtId: 'riverfront_outskirts',
    label: 'Ganga Outskirts',
    subtitle: 'Bridgehead godowns & riverfront tracks',
    pos: { x: 300, y: 0, z: -508 },
    yaw: 0,
    icon: 'river',
  },
  {id:'ft_ghat',districtId:'riverfront_outskirts',label:'Ganga Ghat',subtitle:'Temple terrace and bathing steps',pos:{x:676,y:0,z:-467},yaw:0,icon:'river'},
  {id:'ft_reserve',districtId:'rural_farmland',label:'Wildlife Reserve',subtitle:'Eastern forest trail • predators ahead',pos:{x:1120,y:0,z:0},yaw:-Math.PI/2,icon:'farm'},
  {id:'ft_pass',districtId:'riverfront_outskirts',label:'Western Pass',subtitle:'Ganga between the hills',pos:{x:-988,y:0,z:-521},yaw:1.3,icon:'river'},
  ...venues.filter(v=>['school','library','food','clinic','pharmacy','fuel','cinema','mall','park'].includes(v.category))
    .map(({landmark:l,activity:a}):FastTravelPoint=>({
      id:'ft_'+l.id,districtId:a.districtId,label:a.name,
      subtitle:a.shortLabel+(a.cost?' · ₹'+a.cost:' · Free'),
      pos:{x:l.structure.x,y:0,z:l.structure.z+11.2},yaw:0,icon:'home',
    })),
  ...airports.map((i):FastTravelPoint=>({id:"airport_"+i,label:airportName(i),subtitle:"Passenger terminal • Gate 1",pos:{...airportPoint(i,0,33),y:0},yaw:airportYaw(i)+Math.PI,icon:"highway",districtId:"rural_farmland"})),
  ...stations.map((i):FastTravelPoint=>({id:"rail_"+i,label:hubs[i],subtitle:civic[i]+" • Helipad",pos:{...point(i,0,9),y:0},yaw:i*Math.PI/2,icon:"highway",districtId:"rural_farmland"})),
];

export function getFastTravelPointById(id: string): FastTravelPoint | undefined {
  return FAST_TRAVEL_POINTS.find((pt) => pt.id === id);
}
