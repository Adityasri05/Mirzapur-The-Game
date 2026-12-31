import type { BuildingCollider, DistrictId, Vec3 } from '../types/game';

export type InteriorId = 'player_home'|'courtyard_home'|'indigo_home'
  | 'tripathi_haveli'
  | 'police_station'
  | 'highway_garage'
  | 'highway_dhaba'
  | 'industrial_warehouse';

export interface InteriorRoomDef {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorColor: string;
  lightColor: string;
  lightPos: Vec3;
  lightIntensity: number;
}

export interface InteriorPropDef {
  id: string;
  kind:
    | 'desk'
    | 'table'
    | 'chair'
    | 'sofa'
    | 'shelf'
    | 'cabinet'
    | 'bed'
    | 'crate'
    | 'drum'
    | 'counter'
    | 'tandoor'
    | 'pillar'
    | 'rug'
    | 'statue'
    | 'bars'
    | 'tyre_stack'
    | 'lift_frame'
    | 'painting'
    | 'safe'
    | 'plant';
  x: number;
  y?: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY?: number;
  color: string;
  accent?: string;
  solid?: boolean;
}

export interface InteriorNpcSpot {
  id: string;
  name: string;
  role: string;
  roomId: string;
  x: number;
  z: number;
  rotY: number;
  shirtColor: string;
  pantsColor: string;
  outfitStyle: import('../types/game').OutfitStyle;
  appearance?: import('../types/game').NpcAppearance;
  dialogueId?: string;
}

export interface InteriorWallSegment {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
}

export interface InteriorDefinition {
  id: InteriorId;
  name: string;
  subtitle: string;
  width: number;
  depth: number;
  height: number;
  wallColor: string;
  ceilingColor: string;
  trimColor: string;
  spawnPos: Vec3;
  spawnYaw: number;
  exitDoorPos: Vec3;
  rooms: InteriorRoomDef[];
  walls: InteriorWallSegment[];
  props: InteriorPropDef[];
  npcs: InteriorNpcSpot[];
}

export interface InteriorPortalDef {
  id: string;
  interiorId: InteriorId;
  districtId: DistrictId;
  label: string;
  doorPos: Vec3;
  exitPos: Vec3;
  exitYaw: number;
  doorYaw: number;
}

/**
 * Handcrafted multi-room interiors mounted cleanly at origin (0,0,0) when active.
 * Exterior chunks and colliders suspend rendering while indoors to keep Intel iGPU frame times low.
 */
function home(mirror:boolean):InteriorDefinition{
  const sign=mirror?-1:1;
  const wood=mirror?'#56372b':'#804b35',color=mirror?'#bbd4cf':'#ecd8aa',accent=mirror?'#26576b':'#a7462b';
  const props:InteriorPropDef[]=[];
  function furnish(kind:InteriorPropDef['kind'],x:number,z:number,w:number,h:number,d:number,tint:string,solid=true){
    props.push({kind,id:kind+props.length,x:x*sign,z,w,h,d,color:tint,accent,solid});
  }
  furnish('sofa',-3.65,3.71,3.3,1,1.15,accent);
  furnish('table',-3.6,2,1.65,.47,.78,wood);
  furnish('rug',-3.6,2,4,.03,2.75,'#dea758',false);
  furnish('plant',-5.3,.92,.6,1,.6,wood);
  furnish('shelf',4.92,1,1.55,2.15,.52,wood);
  furnish('table',3.33,2.91,1.75,.85,.96,wood);
  for(const z of [1.9,3.95])furnish('chair',3.33,z,.56,1,.56,wood);
  furnish('bed',-4,-3,2.49,.56,3.26,wood);
  furnish('cabinet',-.72,-3.7,.7,2.5,1.85,wood);
  furnish('counter',3.3,-4.32,4.92,.91,.98,'#394e4b');
  furnish('cabinet',5.21,-2.33,1.08,2.24,1.19,'#bfc8bd');
  if(mirror)furnish('desk',1.12,1.03,1.45,.84,.66,wood);
  return {id:mirror?'indigo_home':'courtyard_home',name:mirror?'Indigo House':'Mohalla House',
    subtitle:'Family residence',width:12,depth:10,height:3.65,wallColor:color,ceilingColor:'#fff5db',trimColor:wood,
    spawnPos:{x:0,y:0,z:3},spawnYaw:0,exitDoorPos:{x:0,y:0,z:4.45},
    rooms:[['Living room',-6,6,0,5],['Bedroom',-6,0,-5,0],['Kitchen',0,6,-5,0]].map(([label,a,b,c,d],i)=>{
      const left=Number(a)*sign,right=Number(b)*sign;
      return {id:'home_'+i,label:String(label),minX:Math.min(left,right),maxX:Math.max(left,right),minZ:+c,maxZ:+d,
        floorColor:i===2?'#b1baba':'#d1b491',lightColor:i===2?'#fffbec':'#ffdcaa',
        lightPos:{x:(left+right)/2,y:3.1,z:(+c+ +d)/2},lightIntensity:8};
    }),
    walls:[[0,5,12,.2],[0,-5,12,.2],[6,0,.2,10],[-6,0,.2,10],[0,-2.5,.16,5],
      [-4.5,0,3,.18],[0,0,2.6,.18],[4.5,0,3,.18]].map(([x,z,w,d],i)=>({id:'wall'+i,x,z,w,d,h:3.65,color})),
    props,npcs:[]};
}
function playerHome():InteriorDefinition {
  const def=home(false);
  def.id='player_home';
  def.name='Chowk House';
  def.subtitle='Your home • Old Quarters';
  def.rooms[2].maxX=3.6;
  def.rooms[2].lightPos.x=1.8;
  def.rooms.push({id:'bath',label:'Bathroom',minX:3.6,maxX:6,minZ:-5,maxZ:0,
    floorColor:'#81a8aa',lightColor:'#e0faff',lightPos:{x:4.8,y:3,z:-2.5},lightIntensity:5});
  def.walls.push({id:'tile',x:3.6,z:-3.43,w:.14,h:3.65,d:3.14,color:'#9fc9cd'},
    {id:'jamb',x:3.6,z:-.18,w:.14,h:3.65,d:.36,color:'#9fc9cd'});
  def.props=def.props.filter(p=>!(p.kind==='cabinet'&&p.x>0||p.kind==='counter'||p.kind==='table'&&p.x<0));
  def.props.push(
    {id:'hob',kind:'counter',x:1.88,z:-4.37,w:2.98,h:.9,d:.98,color:'#293437',accent:'#97613e',solid:true},
    {id:'study',kind:'desk',x:-4.22,z:.66,w:2.96,h:.81,d:.86,color:'#785137',solid:true},
    {id:'vanity',kind:'counter',x:5.55,z:-1.15,w:.62,h:.8,d:1.17,color:'#e3f3fa',solid:true});
  return def;
}
export const INTERIORS: Record<InteriorId, InteriorDefinition> = {
  player_home:playerHome(),courtyard_home:home(false),indigo_home:home(true),
  tripathi_haveli: {
    id: 'tripathi_haveli',
    name: 'Tripathi Niwas',
    subtitle: 'Private Haveli Interior',
    width: 24,
    depth: 18,
    height: 4.8,
    wallColor: '#e4d4b7',
    ceilingColor: '#dfd0b5',
    trimColor: '#7a2c24',
    spawnPos: { x: 0, y: 0, z: 6.4 },
    spawnYaw: 0,
    exitDoorPos: { x: 0, y: 0, z: 8.3 },
    rooms: [
      {
        id: 'reception',
        label: 'Grand Hall',
        minX: -12,
        maxX: 12,
        minZ: 1,
        maxZ: 9,
        floorColor: '#ccb794',
        lightColor: '#ffd48a',
        lightPos: { x: 0, y: 4.1, z: 4.6 },
        lightIntensity: 48,
      },
      {
        id: 'office',
        label: "Kaleen's Office",
        minX: -12,
        maxX: 0,
        minZ: -9,
        maxZ: 1,
        floorColor: '#a68762',
        lightColor: '#ffbe73',
        lightPos: { x: -6, y: 4.0, z: -4.2 },
        lightIntensity: 42,
      },
      {
        id: 'lounge',
        label: 'Family Lounge',
        minX: 0,
        maxX: 12,
        minZ: -9,
        maxZ: 1,
        floorColor: '#b99b76',
        lightColor: '#ffcb80',
        lightPos: { x: 6, y: 4.0, z: -4.2 },
        lightIntensity: 42,
      },
    ],
    walls: [
      // Outer shell
      { id: 'hv_n', x: 0, z: -9, w: 24.6, h: 4.8, d: 0.6, color: '#e4d4b7' },
      { id: 'hv_s', x: 0, z: 9, w: 24.6, h: 4.8, d: 0.6, color: '#e4d4b7' },
      { id: 'hv_w', x: -12, z: 0, w: 0.6, h: 4.8, d: 18.6, color: '#e4d4b7' },
      { id: 'hv_e', x: 12, z: 0, w: 0.6, h: 4.8, d: 18.6, color: '#e4d4b7' },
      // Partition between Reception and Office/Lounge with two wide 3.2m doorways
      { id: 'hv_mid_l', x: -10.2, z: 1, w: 3.6, h: 4.8, d: 0.45, color: '#d7c4a4' },
      { id: 'hv_mid_c', x: 0, z: 1, w: 9.2, h: 4.8, d: 0.45, color: '#d7c4a4' },
      { id: 'hv_mid_r', x: 10.2, z: 1, w: 3.6, h: 4.8, d: 0.45, color: '#d7c4a4' },
      // Center divider between Office and Lounge with connecting archway
      { id: 'hv_div_n', x: 0, z: -6.2, w: 0.45, h: 4.8, d: 5.6, color: '#d7c4a4' },
    ],
    props: [
      // Grand Hall rugs, pillars, plants & brass centerpiece
      { id: 'hv_rug1', kind: 'rug', x: 0, z: 4.8, w: 5.2, h: 0.04, d: 5.4, color: '#7c2421', accent: '#d9a441' },
      { id: 'hv_pil1', kind: 'pillar', x: -4.2, z: 4.8, w: 0.7, h: 4.6, d: 0.7, color: '#ede2cd', solid: true },
      { id: 'hv_pil2', kind: 'pillar', x: 4.2, z: 4.8, w: 0.7, h: 4.6, d: 0.7, color: '#ede2cd', solid: true },
      { id: 'hv_stat', kind: 'statue', x: 0, z: 2.3, w: 1.0, h: 2.0, d: 1.0, color: '#c89b45', accent: '#5a3d28', solid: true },
      { id: 'hv_pl1', kind: 'plant', x: -9.8, z: 7.2, w: 0.8, h: 1.7, d: 0.8, color: '#3b6639', accent: '#8c4c2f' },
      { id: 'hv_pl2', kind: 'plant', x: 9.8, z: 7.2, w: 0.8, h: 1.7, d: 0.8, color: '#3b6639', accent: '#8c4c2f' },
      { id: 'hv_paint1', kind: 'painting', x: 0, y: 2.6, z: 0.7, w: 3.4, h: 1.8, d: 0.1, color: '#2e1e18', accent: '#d9a441' },
      // Office furniture
      { id: 'hv_off_rug', kind: 'rug', x: -6, z: -4.4, w: 5.8, h: 0.04, d: 4.6, color: '#611c19', accent: '#c9a050' },
      { id: 'hv_desk', kind: 'desk', x: -6, z: -5.4, w: 3.2, h: 0.88, d: 1.4, color: '#4a2b19', accent: '#d9a441', solid: true },
      { id: 'hv_ochair', kind: 'chair', x: -6, z: -6.7, w: 0.8, h: 1.15, d: 0.8, color: '#331d12', solid: true },
      { id: 'hv_shelf1', kind: 'shelf', x: -10.9, z: -4.5, w: 0.7, h: 2.8, d: 4.2, color: '#4f301e', accent: '#997a52', solid: true },
      { id: 'hv_safe', kind: 'safe', x: -9.8, z: -7.7, w: 1.2, h: 1.5, d: 1.1, color: '#363b40', accent: '#b89445', solid: true },
      { id: 'hv_guest1', kind: 'chair', x: -7.0, z: -3.7, w: 0.7, h: 0.9, d: 0.7, color: '#5c241d' },
      { id: 'hv_guest2', kind: 'chair', x: -5.0, z: -3.7, w: 0.7, h: 0.9, d: 0.7, color: '#5c241d' },
      // Lounge furniture
      { id: 'hv_lng_rug', kind: 'rug', x: 6, z: -4.4, w: 5.4, h: 0.04, d: 4.4, color: '#3e5445', accent: '#d9a441' },
      { id: 'hv_sofa1', kind: 'sofa', x: 6, z: -6.8, w: 3.6, h: 0.95, d: 1.1, color: '#6b2922', accent: '#c9a050', solid: true },
      { id: 'hv_sofa2', kind: 'sofa', x: 9.2, z: -4.4, w: 1.1, h: 0.95, d: 3.2, color: '#6b2922', accent: '#c9a050', solid: true },
      { id: 'hv_tbl', kind: 'table', x: 6, z: -4.6, w: 2.2, h: 0.52, d: 1.2, color: '#543522', solid: true },
      { id: 'hv_paint2', kind: 'painting', x: 6, y: 2.5, z: -8.62, w: 3.2, h: 1.6, d: 0.1, color: '#382018', accent: '#d9a441' },
    ],
    npcs: [
      {
        id: 'int_hv_kaleen',
        name: 'Akhandanand',
        role: 'Carpet Baron',
        roomId: 'office',
        x: -6,
        z: -6.5,
        rotY: 0,
        shirtColor: '#e8dfc9',
        pantsColor: '#d9ceb5',
        outfitStyle: 'kurta',
        dialogueId: 'dlg_kaleen',
      },
      {
        id: 'int_hv_guard',
        name: 'Haveli Steward',
        role: 'Interior Guard',
        roomId: 'reception',
        x: -2.6,
        z: 3.2,
        rotY: 0.35,
        shirtColor: '#2d3b42',
        pantsColor: '#1f2326',
        outfitStyle: 'vest',
        dialogueId: 'dlg_ambient_guard',
      },
    ],
  },

  police_station: {
    id: 'police_station',
    name: 'Mirzapur Thana',
    subtitle: 'Police Station Interior',
    width: 22,
    depth: 16,
    height: 4.2,
    wallColor: '#e0cfa2',
    ceilingColor: '#d6d2c7',
    trimColor: '#8d352a',
    spawnPos: { x: 0, y: 0, z: 5.5 },
    spawnYaw: 0,
    exitDoorPos: { x: 0, y: 0, z: 7.3 },
    rooms: [
      {
        id: 'reception',
        label: 'Duty Reception',
        minX: -11,
        maxX: 11,
        minZ: 0.5,
        maxZ: 8,
        floorColor: '#9f9b92',
        lightColor: '#fff2d6',
        lightPos: { x: 0, y: 3.7, z: 4.2 },
        lightIntensity: 45,
      },
      {
        id: 'interrogation',
        label: 'Interrogation Room',
        minX: -11,
        maxX: 0,
        minZ: -8,
        maxZ: 0.5,
        floorColor: '#85827b',
        lightColor: '#ffe7b3',
        lightPos: { x: -5.5, y: 3.5, z: -3.8 },
        lightIntensity: 38,
      },
      {
        id: 'lockup',
        label: 'Lockup Cell',
        minX: 0,
        maxX: 11,
        minZ: -8,
        maxZ: 0.5,
        floorColor: '#7a7874',
        lightColor: '#dbe8ff',
        lightPos: { x: 5.5, y: 3.6, z: -3.8 },
        lightIntensity: 30,
      },
    ],
    walls: [
      { id: 'ps_n', x: 0, z: -8, w: 22.6, h: 4.2, d: 0.6, color: '#e0cfa2' },
      { id: 'ps_s', x: 0, z: 8, w: 22.6, h: 4.2, d: 0.6, color: '#e0cfa2' },
      { id: 'ps_w', x: -11, z: 0, w: 0.6, h: 4.2, d: 16.6, color: '#e0cfa2' },
      { id: 'ps_e', x: 11, z: 0, w: 0.6, h: 4.2, d: 16.6, color: '#e0cfa2' },
      // Partition separating Reception from Interrogation (left) & Lockup (right)
      { id: 'ps_mid_l', x: -9.2, z: 0.5, w: 3.6, h: 4.2, d: 0.45, color: '#cfc094' },
      { id: 'ps_mid_c', x: -0.4, z: 0.5, w: 8.6, h: 4.2, d: 0.45, color: '#cfc094' },
      { id: 'ps_mid_r', x: 9.2, z: 0.5, w: 3.6, h: 4.2, d: 0.45, color: '#cfc094' },
      { id: 'ps_div', x: 0, z: -3.75, w: 0.45, h: 4.2, d: 8.5, color: '#cfc094' },
    ],
    props: [
      { id: 'ps_cnt', kind: 'counter', x: 0, z: 2.3, w: 4.8, h: 1.05, d: 1.0, color: '#694e34', accent: '#c9b79c', solid: true },
      { id: 'ps_cab1', kind: 'cabinet', x: -9.8, z: 4.2, w: 0.8, h: 2.0, d: 2.2, color: '#5c666e', solid: true },
      { id: 'ps_cab2', kind: 'cabinet', x: 9.8, z: 4.2, w: 0.8, h: 2.0, d: 2.2, color: '#5c666e', solid: true },
      { id: 'ps_board', kind: 'painting', x: -0.4, y: 2.2, z: 0.2, w: 3.0, h: 1.5, d: 0.1, color: '#1d3557', accent: '#f5e6c4' },
      // Interrogation
      { id: 'ps_int_tbl', kind: 'table', x: -5.5, z: -3.8, w: 2.2, h: 0.82, d: 1.2, color: '#4d4d4b', solid: true },
      { id: 'ps_int_c1', kind: 'chair', x: -5.5, z: -5.1, w: 0.65, h: 0.9, d: 0.65, color: '#3b3c3d' },
      { id: 'ps_int_c2', kind: 'chair', x: -5.5, z: -2.5, w: 0.65, h: 0.9, d: 0.65, color: '#3b3c3d' },
      // Lockup bars & bench
      { id: 'ps_bars', kind: 'bars', x: 5.8, z: -2.0, w: 10.6, h: 3.8, d: 0.22, color: '#2b2f33', solid: true },
      { id: 'ps_bed1', kind: 'bed', x: 7.4, z: -5.9, w: 2.4, h: 0.55, d: 1.2, color: '#6b655c', accent: '#999287', solid: true },
      { id: 'ps_bed2', kind: 'bed', x: 2.9, z: -5.9, w: 2.4, h: 0.55, d: 1.2, color: '#6b655c', accent: '#999287', solid: true },
    ],
    npcs: [
      {
        id: 'int_ps_officer',
        name: 'Inspector Maurya',
        role: 'Duty Officer',
        roomId: 'reception',
        x: 0,
        z: 1.4,
        rotY: 0,
        shirtColor: '#bfa472',
        pantsColor: '#a3895a',
        outfitStyle: 'uniform',
        dialogueId: 'dlg_maurya',
      },
    ],
  },

  highway_garage: {
    id: 'highway_garage',
    name: 'Mirzapur Motor Garage',
    subtitle: 'Service Bay & Parts Shop',
    width: 18,
    depth: 14,
    height: 4.5,
    wallColor: '#8d969c',
    ceilingColor: '#586066',
    trimColor: '#c8372d',
    spawnPos: { x: 0, y: 0, z: 4.6 },
    spawnYaw: 0,
    exitDoorPos: { x: 0, y: 0, z: 6.4 },
    rooms: [
      {
        id: 'bay',
        label: 'Service Bay',
        minX: -9,
        maxX: 9,
        minZ: -3,
        maxZ: 7,
        floorColor: '#66635e',
        lightColor: '#fff5e0',
        lightPos: { x: 0, y: 4.0, z: 2.0 },
        lightIntensity: 48,
      },
      {
        id: 'parts',
        label: 'Parts Counter',
        minX: -9,
        maxX: 9,
        minZ: -7,
        maxZ: -3,
        floorColor: '#7b746a',
        lightColor: '#ffe0a3',
        lightPos: { x: 0, y: 3.8, z: -5.0 },
        lightIntensity: 32,
      },
    ],
    walls: [
      { id: 'gr_n', x: 0, z: -7, w: 18.6, h: 4.5, d: 0.6, color: '#8d969c' },
      { id: 'gr_s', x: 0, z: 7, w: 18.6, h: 4.5, d: 0.6, color: '#8d969c' },
      { id: 'gr_w', x: -9, z: 0, w: 0.6, h: 4.5, d: 14.6, color: '#8d969c' },
      { id: 'gr_e', x: 9, z: 0, w: 0.6, h: 4.5, d: 14.6, color: '#8d969c' },
    ],
    props: [
      { id: 'gr_lift', kind: 'lift_frame', x: -3.2, z: 0.8, w: 3.2, h: 3.4, d: 4.8, color: '#c8372d', accent: '#2f3235', solid: false },
      { id: 'gr_tyre1', kind: 'tyre_stack', x: 6.4, z: 1.5, w: 1.0, h: 1.5, d: 1.0, color: '#1b1d1f', solid: true },
      { id: 'gr_tyre2', kind: 'tyre_stack', x: 6.4, z: 3.0, w: 1.0, h: 1.1, d: 1.0, color: '#1b1d1f', solid: true },
      { id: 'gr_cnt', kind: 'counter', x: 0, z: -3.5, w: 6.2, h: 1.05, d: 1.1, color: '#394650', accent: '#d9a441', solid: true },
      { id: 'gr_shelf', kind: 'shelf', x: -6.8, z: -5.8, w: 3.8, h: 2.6, d: 0.8, color: '#4c575f', solid: true },
      { id: 'gr_drum1', kind: 'drum', x: 6.8, z: -5.0, w: 0.8, h: 1.1, d: 0.8, color: '#2b5f8a', solid: true },
      { id: 'gr_drum2', kind: 'drum', x: 5.7, z: -5.3, w: 0.8, h: 1.1, d: 0.8, color: '#a83c2a', solid: true },
      { id: 'gr_cab', kind: 'cabinet', x: -7.8, z: 1.0, w: 0.9, h: 1.8, d: 2.2, color: '#9c2d24', solid: true },
    ],
    npcs: [
      {
        id: 'int_gr_mech',
        name: 'Ustad Salim',
        role: 'Head Mechanic',
        roomId: 'parts',
        x: 0.4,
        z: -4.8,
        rotY: 0,
        shirtColor: '#36566e',
        pantsColor: '#252a30',
        outfitStyle: 'shirt',
        dialogueId: 'dlg_salim',
      },
    ],
  },

  highway_dhaba: {
    id: 'highway_dhaba',
    name: 'Sher-e-Purvanchal Dhaba',
    subtitle: 'Highway Eatery & Kitchen',
    width: 18,
    depth: 13,
    height: 3.8,
    wallColor: '#e2cba4',
    ceilingColor: '#694e34',
    trimColor: '#9e3e24',
    spawnPos: { x: 0, y: 0, z: 4.2 },
    spawnYaw: 0,
    exitDoorPos: { x: 0, y: 0, z: 5.9 },
    rooms: [
      {
        id: 'dining',
        label: 'Dining Hall',
        minX: -9,
        maxX: 9,
        minZ: -1.5,
        maxZ: 6.5,
        floorColor: '#a68b6b',
        lightColor: '#ffc570',
        lightPos: { x: 0, y: 3.3, z: 2.4 },
        lightIntensity: 44,
      },
      {
        id: 'kitchen',
        label: 'Tandoor Kitchen',
        minX: -9,
        maxX: 9,
        minZ: -6.5,
        maxZ: -1.5,
        floorColor: '#8d7a64',
        lightColor: '#ffad5e',
        lightPos: { x: 0, y: 3.3, z: -4.2 },
        lightIntensity: 36,
      },
    ],
    walls: [
      { id: 'dh_n', x: 0, z: -6.5, w: 18.6, h: 3.8, d: 0.6, color: '#e2cba4' },
      { id: 'dh_s', x: 0, z: 6.5, w: 18.6, h: 3.8, d: 0.6, color: '#e2cba4' },
      { id: 'dh_w', x: -9, z: 0, w: 0.6, h: 3.8, d: 13.6, color: '#e2cba4' },
      { id: 'dh_e', x: 9, z: 0, w: 0.6, h: 3.8, d: 13.6, color: '#e2cba4' },
    ],
    props: [
      { id: 'dh_t1', kind: 'table', x: -4.4, z: 1.8, w: 2.6, h: 0.78, d: 1.2, color: '#6b4426', solid: true },
      { id: 'dh_t2', kind: 'table', x: 4.4, z: 1.8, w: 2.6, h: 0.78, d: 1.2, color: '#6b4426', solid: true },
      { id: 'dh_t3', kind: 'table', x: -4.4, z: 4.4, w: 2.6, h: 0.78, d: 1.2, color: '#6b4426', solid: true },
      { id: 'dh_t4', kind: 'table', x: 4.4, z: 4.4, w: 2.6, h: 0.78, d: 1.2, color: '#6b4426', solid: true },
      { id: 'dh_cnt', kind: 'counter', x: 0, z: -1.6, w: 7.4, h: 1.0, d: 1.0, color: '#7c4529', accent: '#c8cfd4', solid: true },
      { id: 'dh_tan', kind: 'tandoor', x: -4.2, z: -4.5, w: 1.5, h: 1.3, d: 1.5, color: '#8f4d2c', accent: '#ff7b2e', solid: true },
      { id: 'dh_shelf', kind: 'shelf', x: 4.8, z: -5.4, w: 4.6, h: 2.2, d: 0.8, color: '#5c3c24', solid: true },
      { id: 'dh_menu', kind: 'painting', x: 0, y: 2.4, z: -6.1, w: 4.2, h: 1.3, d: 0.1, color: '#263829', accent: '#f5e2a4' },
    ],
    npcs: [
      {
        id: 'int_dh_owner',
        name: 'Chacha Ramu',
        role: 'Dhaba Owner',
        roomId: 'kitchen',
        x: 0,
        z: -2.9,
        rotY: 0,
        shirtColor: '#e8dcc8',
        pantsColor: '#5c4b3c',
        outfitStyle: 'kurta',
        dialogueId: 'dlg_ramu',
      },
    ],
  },

  industrial_warehouse: {
    id: 'industrial_warehouse',
    name: 'East Godown #4',
    subtitle: 'Industrial Storage Yard',
    width: 24,
    depth: 18,
    height: 5.6,
    wallColor: '#7d8285',
    ceilingColor: '#484d52',
    trimColor: '#474c52',
    spawnPos: { x: 0, y: 0, z: 6.4 },
    spawnYaw: 0,
    exitDoorPos: { x: 0, y: 0, z: 8.3 },
    rooms: [
      {
        id: 'storage',
        label: 'Main Godown Floor',
        minX: -12,
        maxX: 12,
        minZ: -3,
        maxZ: 9,
        floorColor: '#696662',
        lightColor: '#ffe9b8',
        lightPos: { x: 0, y: 5.0, z: 2.8 },
        lightIntensity: 52,
      },
      {
        id: 'cabin',
        label: 'Dispatch Office',
        minX: -12,
        maxX: 12,
        minZ: -9,
        maxZ: -3,
        floorColor: '#7a7065',
        lightColor: '#ffd285',
        lightPos: { x: -4.5, y: 4.2, z: -6.0 },
        lightIntensity: 38,
      },
    ],
    walls: [
      { id: 'wh_n', x: 0, z: -9, w: 24.6, h: 5.6, d: 0.6, color: '#7d8285' },
      { id: 'wh_s', x: 0, z: 9, w: 24.6, h: 5.6, d: 0.6, color: '#7d8285' },
      { id: 'wh_w', x: -12, z: 0, w: 0.6, h: 5.6, d: 18.6, color: '#7d8285' },
      { id: 'wh_e', x: 12, z: 0, w: 0.6, h: 5.6, d: 18.6, color: '#7d8285' },
      // Partition separating office cabin on north-west side
      { id: 'wh_cab_s', x: -7.2, z: -3, w: 9.6, h: 3.4, d: 0.35, color: '#5c6064' },
      { id: 'wh_cab_e', x: -2.4, z: -7.2, w: 0.35, h: 3.4, d: 3.6, color: '#5c6064' },
    ],
    props: [
      { id: 'wh_cr1', kind: 'crate', x: -7.8, z: 4.2, w: 2.2, h: 1.8, d: 2.2, color: '#9c7848', solid: true },
      { id: 'wh_cr2', kind: 'crate', x: -5.2, z: 4.2, w: 2.0, h: 2.4, d: 2.0, color: '#8a683c', solid: true },
      { id: 'wh_cr3', kind: 'crate', x: 7.2, z: 3.4, w: 2.4, h: 2.0, d: 2.4, color: '#a17e4f', solid: true },
      { id: 'wh_cr4', kind: 'crate', x: 7.2, z: 0.2, w: 2.2, h: 2.6, d: 2.2, color: '#7d5f38', solid: true },
      { id: 'wh_cr5', kind: 'crate', x: 7.2, z: -4.2, w: 2.6, h: 1.6, d: 2.6, color: '#917044', solid: true },
      { id: 'wh_dr1', kind: 'drum', x: 3.2, z: 5.2, w: 0.9, h: 1.2, d: 0.9, color: '#2b4d6e', solid: true },
      { id: 'wh_dr2', kind: 'drum', x: 4.3, z: 4.8, w: 0.9, h: 1.2, d: 0.9, color: '#8c2d23', solid: true },
      { id: 'wh_dr3', kind: 'drum', x: 3.8, z: 3.7, w: 0.9, h: 1.2, d: 0.9, color: '#3b6b45', solid: true },
      { id: 'wh_desk', kind: 'desk', x: -7.5, z: -6.4, w: 2.6, h: 0.85, d: 1.2, color: '#4f3b2b', solid: true },
      { id: 'wh_safe', kind: 'safe', x: -10.4, z: -7.4, w: 1.2, h: 1.6, d: 1.1, color: '#363b40', accent: '#c9a050', solid: true },
      { id: 'wh_shelf', kind: 'shelf', x: 2.4, z: -7.8, w: 5.2, h: 3.2, d: 1.0, color: '#4a5258', solid: true },
    ],
    npcs: [
      {
        id: 'int_wh_foreman',
        name: 'Maqbool',
        role: 'Godown Foreman',
        roomId: 'cabin',
        x: -7.5,
        z: -5.2,
        rotY: 0,
        shirtColor: '#40454a',
        pantsColor: '#252629',
        outfitStyle: 'jacket',
        dialogueId: 'dlg_maqbool',
      },
    ],
  },
};

/**
 * Every exterior door portal connecting the open world to a real enterable interior.
 * Zero fake doors: every portal opens into a complete multi-room furnished space.
 */
export const INTERIOR_PORTALS: InteriorPortalDef[] = [
  // Town-Core Tripathi Niwas main door
  {
    id: 'portal_town_haveli',
    interiorId: 'tripathi_haveli',
    districtId: 'main_chowk',
    label: 'Enter Tripathi Niwas',
    doorPos: { x: 42, y: 0, z: -22.2 },
    exitPos: { x: 42, y: 0, z: -20.2 },
    exitYaw: Math.PI,
    doorYaw: 0,
  },
  // Tripathi Estate District Grand Haveli door
  {
    id: 'portal_estate_haveli',
    interiorId: 'tripathi_haveli',
    districtId: 'tripathi_estate',
    label: 'Enter Estate Haveli',
    doorPos: { x: 240, y: 0, z: -232.5 },
    exitPos: { x: 240, y: 0, z: -229.5 },
    exitYaw: Math.PI,
    doorYaw: 0,
  },
  // Town-Core Mirzapur Thana front door
  {
    id: 'portal_town_thana',
    interiorId: 'police_station',
    districtId: 'main_chowk',
    label: 'Enter Police Station',
    doorPos: { x: 38, y: 0, z: 17.8 },
    exitPos: { x: 38, y: 0, z: 15.8 },
    exitYaw: 0,
    doorYaw: Math.PI,
  },
  // Police District HQ front door
  {
    id: 'portal_admin_thana',
    interiorId: 'police_station',
    districtId: 'admin_thana',
    label: 'Enter District Police HQ',
    doorPos: { x: 240, y: 0, z: 230.5 },
    exitPos: { x: 240, y: 0, z: 227.5 },
    exitYaw: 0,
    doorYaw: Math.PI,
  },
  // Industrial East Godown #4
  {
    id: 'portal_industrial_warehouse',
    interiorId: 'industrial_warehouse',
    districtId: 'industrial_yards',
    label: 'Enter East Godown #4',
    doorPos: { x: 342, y: 0, z: -28.0 },
    exitPos: { x: 342, y: 0, z: -25.2 },
    exitYaw: Math.PI,
    doorYaw: 0,
  },
  // Highway Corridor Dhaba
  {
    id: 'portal_highway_dhaba',
    interiorId: 'highway_dhaba',
    districtId: 'highway_corridor',
    label: 'Enter Highway Dhaba',
    doorPos: { x: -135, y: 0, z: 371.5 },
    exitPos: { x: -135, y: 0, z: 374.5 },
    exitYaw: Math.PI,
    doorYaw: 0,
  },
  // Highway Corridor Motor Garage
  {
    id: 'portal_highway_garage',
    interiorId: 'highway_garage',
    districtId: 'highway_corridor',
    label: 'Enter Motor Garage',
    doorPos: { x: -225, y: 0, z: 372.0 },
    exitPos: { x: -225, y: 0, z: 375.2 },
    exitYaw: Math.PI,
    doorYaw: 0,
  },
];

export function getInteriorColliders(interiorId: InteriorId): BuildingCollider[] {
  const def = INTERIORS[interiorId];
  const out: BuildingCollider[] = def.walls.map((w) => ({
    id: w.id,
    label: def.name,
    x: w.x,
    z: w.z,
    width: w.w,
    depth: w.d,
    height: w.h,
    kind: 'house',
  }));
  for (const p of def.props) {
    if (!p.solid) continue;
    out.push({
      id: p.id,
      label: p.kind,
      x: p.x,
      z: p.z,
      width: p.w,
      depth: p.d,
      height: p.h,
      kind: 'shed',
    });
  }
  return out;
}

export function getInteriorRoomAt(interiorId: InteriorId, x: number, z: number): InteriorRoomDef {
  const def = INTERIORS[interiorId];
  for (const r of def.rooms) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r;
    }
  }
  return def.rooms[0];
}

export function findNearestPortal(x: number, z: number, maxDist = 3.6): InteriorPortalDef | null {
  let best: InteriorPortalDef | null = null;
  let bestD = maxDist;
  for (const p of INTERIOR_PORTALS) {
    const d = Math.hypot(x - p.doorPos.x, z - p.doorPos.z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
