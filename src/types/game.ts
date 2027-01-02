export type GamePhase =
  | 'title'
  | 'playing'
  | 'briefing'
  | 'dialogue'
  | 'paused'
  | 'missionComplete'
  | 'dead'
  | 'missionFailed';

export type CameraMode = 'third-person' | 'first-person';

export type TimeOfDay = 'day' | 'dusk' | 'night';

export type WeatherType = 'clear' | 'haze' | 'dust' | 'fog' | 'rain' | 'monsoon';

export type GraphicsQuality = 'auto' | 'performance' | 'high';

export type CharacterId = 'guddu' | 'bablu' | 'munna' | 'kaleen';

/** Episode-free open-world mission identifiers & categories */
export type MissionCategory = 'main' | 'character' | 'side' | 'activity' | 'event';
export type MissionId = string;
export type MissionStepId = string;
export type MissionStatus = 'locked' | 'available' | 'active' | 'completed' | 'failed';

export type DistrictId =
  | 'main_chowk'
  | 'residential_mohalla'
  | 'tripathi_estate'
  | 'admin_thana'
  | 'industrial_yards'
  | 'highway_corridor'
  | 'rural_farmland'
  | 'riverfront_outskirts';

export type ChunkLod = 'unloaded' | 'far' | 'mid' | 'detail';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BuildingCollider {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY?: number;
  chunkKey?: string;
  kind:
    | 'shop'
    | 'house'
    | 'mansion'
    | 'mansion_wall'
    | 'police'
    | 'police_wall'
    | 'tea_stall'
    | 'warehouse'
    | 'dhaba'
    | 'pump'
    | 'shed'
    | 'monument';
}

export interface DistrictDefinition {
  id: DistrictId;
  name: string;
  shortLabel: string;
  description: string;
  color: string;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  anchor: Vec3;
}

export interface ChunkStructureDef {
  facesNorth?: boolean;
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  trimColor: string;
  kind: 'house' | 'shop' | 'warehouse' | 'dhaba' | 'pump' | 'shed' | 'haveli' | 'police' | 'garage';
  hasDoorBeacon?: boolean;
  doorOffset?: Vec3;
}

export interface ChunkTreeDef {
  x: number;
  z: number;
  scale: number;
}

export interface ChunkRoadStrip {
  x: number;
  z: number;
  width: number;
  depth: number;
  orientation?: 'ew' | 'ns';
  tier?: 'highway' | 'arterial' | 'secondary' | 'lane';
  isBridge?: boolean;
  hasMedian?: boolean;
}

export interface WorldChunkData {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  districtId: DistrictId;
  /** True for the central playable town chunk whose handcrafted geometry lives in TownWorld */
  isCoreChunk: boolean;
  /** True when the chunk already lies under TownWorld's 360m x 360m ground mesh */
  underLegacyGround: boolean;
  colliders: BuildingCollider[];
  structures: ChunkStructureDef[];
  trees: ChunkTreeDef[];
  roads: ChunkRoadStrip[];
  junctions: Array<{ id: string; x: number; z: number; sizeX: number; sizeZ: number; hasSignal: boolean }>;
  signs: Array<{ id: string; x: number; z: number; yaw: number; title: string; subtitle: string }>;
  water: Array<{ id: string; x: number; z: number; width: number; depth: number; kind: 'river' | 'pond' }>;
  fields: Array<{ id: string; x: number; z: number; width: number; depth: number; color: string; stripeColor: string }>;
  props: Array<{ id: string; kind: string; x: number; z: number; rotY?: number; color?: string }>;
}

export interface ChunkStats {
  activeChunkKey: string;
  activeCx: number;
  activeCz: number;
  districtId: DistrictId;
  detailCount: number;
  midCount: number;
  farCount: number;
  loadedTotal: number;
  totalChunks: number;
  spatialColliderCount: number;
  streamedColliderCount: number;
}

export interface GameClockState {
  day: number;
  hour: number; // 0..23.999
  timeScale: number; // game minutes per real second
  paused: boolean;
}

export type OutfitStyle =
  | 'kurta'
  | 'shirt'
  | 'vest'
  | 'jacket'
  | 'uniform'
  | 'sari'
  | 'salwar_kurta';

export type HumanGender = 'male' | 'female';
export type HumanAgeGroup = 'young' | 'adult' | 'senior';
export type HumanHairStyle =
  | 'short_crop'
  | 'swept_back'
  | 'parted_neat'
  | 'receding_senior'
  | 'female_bun'
  | 'female_braid';
export type HumanFootwear = 'shoes' | 'sandals' | 'boots';

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  title: string;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  accentColor: string;
  description: string;
  outfitStyle: OutfitStyle;
  appearance?: NpcAppearance;
  unlockedByDefault: boolean;
}

export type NpcRole =
  | 'story'
  | 'shopkeeper'
  | 'customer'
  | 'pedestrian'
  | 'tea_customer'
  | 'driver'
  | 'mechanic'
  | 'villager'
  | 'police'
  | 'guard'
  | 'worker'
  | 'resident';

export type NpcBehaviorState =
  | 'idle'
  | 'walk'
  | 'work'
  | 'sit'
  | 'talk'
  | 'patrol'
  | 'alert'
  | 'flee'
  | 'indoor'
  | 'combat'
  | 'cover'
  | 'surrender'
  | 'search'
  | 'arrest';

export type NpcSimZone = 'active' | 'mid' | 'culled';

export interface NpcScheduleBlock {
  startHour: number; // inclusive 0..24
  endHour: number; // exclusive 0..24 (wraps if startHour > endHour)
  behavior: 'idle' | 'walk' | 'work' | 'sit' | 'talk' | 'patrol' | 'indoor';
  anchor?: Vec3;
  rotationY?: number;
  waypoints?: Vec3[];
  walkSpeed?: number;
}

export interface NpcAppearance {
  gender?: HumanGender;
  ageGroup?: HumanAgeGroup;
  heightScale?: number;
  widthScale?: number;
  hairStyle?: HumanHairStyle;
  headgear?: 'none' | 'cap' | 'gamcha' | 'turban' | 'helmet';
  facialHair?: 'none' | 'mustache' | 'beard';
  footwear?: HumanFootwear;
  hasGlasses?: boolean;
  scarfColor?: string;
}

export interface NpcDefinition {
  id: string;
  name: string;
  role: string;
  roleCategory?: NpcRole;
  districtId?: DistrictId;
  characterId?: CharacterId;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  accentColor?: string;
  outfitStyle: OutfitStyle;
  appearance?: NpcAppearance;
  position: Vec3;
  rotationY: number;
  waypoints?: Vec3[];
  walkSpeed?: number;
  defaultBehavior?: 'idle' | 'walk' | 'work' | 'sit' | 'talk' | 'patrol';
  schedule?: NpcScheduleBlock[];
  /** Optional doorway coordinate the NPC approaches before slipping indoors at night */
  homeDoorPos?: Vec3;
  /** Optional ambient partner ID for NPC-to-NPC chats */
  ambientGroup?: string;
  ambientLines?: string[];
  personality?: string;
  isPolicePatrol?: boolean;
  isGuard?: boolean;
  faction?: GangFaction;
  combatProfile?: CombatProfile;
  maxHealth?: number;
  weaponId?: WeaponId;
  alertRange?: number;
  interactable: boolean;
  dialogueId?: string;
  talkPrompt?: string;
  relationshipKey?: string;
}

export interface DialogueChoiceEffect {
  moneyDelta?: number;
  wantedDelta?: number;
  healthDelta?: number;
  choiceKey?: string;
  choiceValue?: string;
  storyFlag?: string;
  relationshipDelta?: { npcId: string; delta: number };
  reputationDelta?: Partial<Record<GangFaction, number>>;
  districtHostilityDelta?: { districtId: DistrictId; delta: number };
  unlockCharacter?: CharacterId;
  unlockActivity?: ActivityId;
  advanceMissionTo?: MissionStepId;
  failMissionReason?: string;
  toast?: string;
}

export interface DialogueCondition {
  minRelationship?: number;
  maxRelationship?: number;
  requiresMissionStep?: MissionStepId | MissionStepId[];
  requiresCompletedMission?: MissionId;
  requiresChoice?: { key: string; value: string };
  minRepeatCount?: number;
  maxRepeatCount?: number;
  minMoney?: number;
  minWanted?: number;
  timeOfDay?: TimeOfDay[];
}

export interface DialogueChoice {
  id: string;
  label: string;
  sublabel?: string;
  nextNodeId?: string;
  condition?: DialogueCondition;
  effect?: DialogueChoiceEffect;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  role: string;
  text: string;
  /** Optional Hinglish/Hindi secondary line or accent tag */
  mood?: 'neutral' | 'warm' | 'tense' | 'stern' | 'amused' | 'wary';
  voiceLineId?: string;
  choices?: DialogueChoice[];
  nextNodeId?: string;
  onEnterEffect?: DialogueChoiceEffect;
}

export interface DialogueTree {
  id: string;
  title: string;
  startNodeId: string;
  repeatStartNodeId?: string;
  npcId?: string;
  relationshipKey?: string;
  nodes: Record<string, DialogueNode>;
}

export interface AmbientSubtitle {
  speaker: string;
  text: string;
  npcId: string;
  expiresAt: number;
}

export type MissionObjectiveType =
  | 'reach'
  | 'talk'
  | 'follow'
  | 'collect'
  | 'deliver'
  | 'investigate'
  | 'defeat'
  | 'escape_police'
  | 'protect'
  | 'drive'
  | 'survive'
  | 'choice'
  | 'multi'
  | 'timed';

export type CampaignEndingId =
  | 'tripathi_successor'
  | 'independent_kingpin'
  | 'purvanchal_reckoning';

export type ActivityId =
  | `venue_${number}`
  | 'dhaba_meal'
  | 'garage_tune'
  | 'safehouse_rest'
  | 'tea_gossip'
  | 'bazaar_courier'
  | 'territory_patrol'
  | 'police_tipoff'
  | 'highway_sprint';

export interface OpenWorldActivityDef {
  id: ActivityId;
  name: string;
  shortLabel: string;
  description: string;
  districtId: DistrictId;
  pos: Vec3;
  npcId?: string;
  cost: number;
  rewardMoney: number;
  reputationDelta?: Partial<Record<GangFaction, number>>;
  kind: 'study' | 'film' | 'heal' | 'repair' | 'rest' | 'intel' | 'courier' | 'skirmish' | 'law' | 'race';
  color: string;
  repeatable: boolean;
}

export interface MissionStep {
  id: MissionStepId;
  title: string;
  objective: string;
  objectiveType?: MissionObjectiveType;
  markerPos?: Vec3;
  markerLabel?: string;
  targetNpcId?: string;
  targetFaction?: GangFaction;
  requiresVehicle?: boolean;
  triggerRadius?: number;
  /** Required count for collect/investigate/defeat/multi steps */
  targetCount?: number;
  /** Optional countdown timer in seconds for timed/survive/protect steps */
  timeLimitSec?: number;
  /** Optional hold/survive duration in seconds */
  durationSec?: number;
  /** Label for collect/investigate prompt */
  itemLabel?: string;
  /** Optional sub-objectives displayed in HUD/Journal */
  subObjectives?: string[];
  /** Fail mission if wanted level exceeds threshold */
  failIfWantedAbove?: number;
  /** Choice key required to automatically progress choice steps */
  choiceKey?: string;
  /** Dialogue tree override when interacting with targetNpcId during this step */
  dialogueOverrideId?: string;
  /** Auto-advance to this step once objective condition completes */
  nextStepId?: MissionStepId;
  /** Story flag written on completing this step */
  setFlag?: string;
}

export interface MissionDefinition {
  id: MissionId;
  category: MissionCategory;
  act?: 1 | 2 | 3 | 4;
  order?: number;
  districtId?: DistrictId;
  giverNpcId?: string;
  title: string;
  summary: string;
  prerequisites: MissionId[];
  requiredChoice?: { key: string; value: string };
  minReputation?: { faction: GangFaction; value: number };
  involvedCharacters: CharacterId[];
  rewardMoney: number;
  rewardNote: string;
  rewardReputation?: Partial<Record<GangFaction, number>>;
  rewardTrust?: Record<string, number>;
  rewardDistrictHostility?: Partial<Record<DistrictId, number>>;
  storyFlagOnComplete?: string;
  unlocksActivity?: ActivityId;
  isEndingMission?: boolean;
  failureNote?: string;
  disclaimer: string;
  steps: MissionStep[];
}

export interface GameSettings {
  muted: boolean;
  volume: number;
  vehicleVolume?: number;
  timeOfDay: TimeOfDay;
  cameraSensitivity: number;
  graphicsQuality: GraphicsQuality;
  invertY: boolean;
  showPerfMonitor: boolean;
}

export type VehicleCategory =
  | 'motorcycle'
  | 'scooter'
  | 'sedan'
  | 'suv'
  | 'jeep'
  | 'pickup'
  | 'auto'
  | 'truck';

export interface VehiclePhysicsConfig {
  mass: number;
  maxForwardSpeed: number; // m/s
  maxReverseSpeed: number; // m/s (negative)
  acceleration: number; // m/s^2
  braking: number; // m/s^2
  handbrakeDecel: number;
  coastDrag: number;
  steeringRate: number; // rad/s
  turnSpeedFalloff: number;
  leanAngle: number; // rad (2-wheelers lean into turns, 4-wheelers tilt slightly)
  isTwoWheeler: boolean;
  gearCount: number;
  grip: number;
}

export interface VehicleSpec {
  category: VehicleCategory;
  displayName: string;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelBase: number;
  colliderHalfExtents: [number, number, number];
  driverSeatOffset: Vec3;
  cameraDist: number;
  cameraHeight: number;
  firstPersonEye: Vec3;
  maxHealth: number;
  engineTone: 'thump' | 'buzz' | 'smooth' | 'rumble' | 'diesel' | 'heavy';
  physics: VehiclePhysicsConfig;
  defaultColors: string[];
}

export interface FleetVehicleSpawnDef {
  id: string;
  label: string;
  category: VehicleCategory;
  districtId: DistrictId;
  color: string;
  accentColor?: string;
  variant?: 'standard' | 'police' | 'cargo' | 'taxi';
  position: Vec3;
  yaw: number;
  playerOwned?: boolean;
}

export interface VehicleSaveState {
  pos: Vec3;
  yaw: number;
  health: number;
  fuel: number;
  category?: VehicleCategory;
  color?: string;
  label?: string;
}

/** Legacy v1 save schema kept strictly for automatic migration to Save v2 */
export interface SaveDataV1 {
  version: 1;
  savedAt: number;
  playerPos: Vec3;
  playerYaw: number;
  bikePos: Vec3;
  bikeYaw: number;
  inVehicle: boolean;
  health: number;
  money: number;
  wantedLevel: number;
  activeMissionId: string;
  missionStepId: string;
  completedMissions: string[];
  unlockedCharacters: CharacterId[];
  activeCharacterId: CharacterId;
  choices: Record<string, string>;
  settings: Partial<GameSettings>;
}

/** Open-World Save v2 schema */
export interface SaveData {
  version: 2;
  savedAt: number;
  playerPos: Vec3;
  playerYaw: number;
  activeCharacterId: CharacterId;
  unlockedCharacters: CharacterId[];
  activeVehicleId: string | null;
  vehicles: Record<string, VehicleSaveState>;
  health: number;
  money: number;
  wantedLevel: number;
  inventory: Record<string, number>;
  relationships: Record<string, number>;
  missions: {
    activeMissionId: MissionId;
    checkpoint?: {pos: Vec3; yaw: number};
    activeStepId: MissionStepId;
    completed: MissionId[];
    failed: MissionId[];
    choices: Record<string, string>;
    storyFlags?: Record<string, boolean>;
    unlockedActivities?: ActivityId[];
    stepProgress?: number;
    stepTimerSec?: number;
    endingId?: CampaignEndingId | null;
    rewardsEarned?: number;
  };
  world: {
    gameDay: number;
    gameHour: number;
    weather: WeatherType;
    discoveredDistricts: DistrictId[];
  };
  weapons?: WeaponLoadoutSaveState;
  crime?: CrimeSaveState;
  settings: GameSettings;
}

export type WeaponId = 'fists' | 'iron_rod' | 'lathi' | 'country_pistol' | 'revolver';
export type WeaponCategory = 'melee' | 'firearm';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  category: WeaponCategory;
  damage: number;
  range: number;
  cooldown: number;
  staminaCost: number;
  knockback: number;
  magSize: number;
  reloadSec: number;
  maxCondition: number;
  wearPerUse: number;
  noiseRadius: number;
  isLethal: boolean;
  color: string;
}

export interface WeaponSlotState {
  id: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
  condition: number;
}

export interface WeaponLoadoutSaveState {
  equippedId: WeaponId;
  slots: Partial<Record<WeaponId, WeaponSlotState>>;
}

export type GangFaction = 'tripathi' | 'shukla' | 'local_bazaar' | 'police' | 'civilian';

export type CombatProfile =
  | 'aggressive'
  | 'armed_guard'
  | 'defensive_bodyguard'
  | 'civilian'
  | 'police';

export type PolicePhase = 'calm' | 'investigating' | 'pursuing' | 'searching' | 'roadblock';

export type CrimeKind =
  | 'assault'
  | 'weapon_brandish'
  | 'gunshot'
  | 'vehicle_ram'
  | 'trespass'
  | 'resisting_arrest';

export interface CrimeEvidence {
  id: string;
  kind: CrimeKind;
  x: number;
  z: number;
  districtId: DistrictId;
  severity: number;
  witnessNpcId?: string;
  timestamp: number;
  investigated: boolean;
}

export interface CrimeSaveState {
  suspicion: number;
  wantedHeat: number;
  districtHostility: Partial<Record<DistrictId, number>>;
  gangReputation: Partial<Record<GangFaction, number>>;
  totalCrimes: number;
  arrests: number;
  escapes: number;
}

export interface InteractionTarget {
  type: 'npc' | 'vehicle' | 'door' | 'exit_door' | 'objective' | 'activity';
  id: string;
  label: string;
  keyHint: 'E' | 'F';
  distance: number;
  vehicleCategory?: VehicleCategory;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'gold' | 'danger' | 'success';
}
