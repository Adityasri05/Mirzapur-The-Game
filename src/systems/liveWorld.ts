import type {
  AmbientSubtitle,
  GangFaction,
  NpcBehaviorState,
  NpcSimZone,
  PolicePhase,
  Vec3,
  VehicleCategory,
  WeaponId,
} from '../types/game';

/**
 * Mutable 60fps runtime bridge shared between the R3F physics loop,
 * camera rig, NPC reactions, vehicle fleet, traffic AI, combat, police pursuit,
 * minimap canvas, and HUD widgets. Updating fields here never triggers React re-renders.
 */
export interface LiveNpcState {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  behavior: NpcBehaviorState;
  zone: NpcSimZone;
  visible: boolean;
  alertTimer: number;
  health?: number;
  maxHealth?: number;
  hostile?: boolean;
  surrendered?: boolean;
  faction?: GangFaction;
  weaponId?: WeaponId;
  inCover?: boolean;
  seatAnchorId?: string | null;
  seatHeight?: number | null;
  knockdownTimer?: number;
  recoverTimer?: number;
}

export interface LivePoliceUnit {
  id: string;
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  sirenOn: boolean;
}

export interface LiveRoadblock {
  id: string;
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  orientation: 'ew' | 'ns';
  width: number;
}

export interface LiveTracer {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  color: string;
  expiresAt: number;
}

export interface CombatTelemetry {
  equippedWeaponId: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
  condition: number;
  stamina: number;
  blocking: boolean;
  dodging: boolean;
  reloading: boolean;
  reloadProgress: number;
  activeCombatNpcCount: number;
  hostileNpcCount: number;
  surrenderedNpcCount: number;
  coverNpcCount: number;
  shotsFired: number;
  hitsLanded: number;
}

export interface PoliceCrimeTelemetry {
  wantedLevel: number;
  wantedHeat: number;
  suspicion: number;
  phase: PolicePhase;
  searchTimerSec: number;
  arrestProgress: number;
  activePursuitVehicles: number;
  activeRoadblocks: number;
  evidenceCount: number;
  totalCrimes: number;
  arrests: number;
  escapes: number;
  districtHostility: number;
  tripathiRep: number;
  shuklaRep: number;
}

export interface LiveVehicleState {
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

export interface EjectedDriverEntity {
  id: string;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  age: number;
  duration: number;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  accentColor?: string;
  outfitStyle: import('../types/game').OutfitStyle;
  appearance?: import('../types/game').NpcAppearance;
  flee: boolean;
}

export interface ContactTelemetryStats {
  parkedCollidersActive: number;
  trafficCollidersActive: number;
  npcCollidersActive: number;
  playerContacts: number;
  stumblesTriggered: number;
  knockdownsTriggered: number;
  rapierEventsReceived: number;
}

export interface CollisionDiagState {
  source: string;
  bodyType: 'dynamic' | 'kinematicPosition' | 'fixed' | 'none';
  preContactSpeed: number;
  normalClosingSpeed: number;
  eventCount: number;
  rapierEventCount: number;
  reaction: 'none' | 'stumble' | 'knockdown';
  poseMode: string;
  torsoTiltDeg: number;
  inputLocked: boolean;
  lastHitAt: number | null;
  fallStartedAt: number | null;
  recoverStartedAt: number | null;
  restoredAt: number | null;
}

export type CollisionLabScenarioId =
  | 'walk_auto'
  | 'sprint_sedan'
  | 'veh_slow_hit'
  | 'veh_med_hit'
  | 'npc_contact';

export interface CollisionLabState {
  activeScenario: CollisionLabScenarioId | null;
  elapsedSec: number;
  restorePos: Vec3 | null;
  restoreYaw: number;
  autoMove: {
    active: boolean;
    dirX: number;
    dirZ: number;
    sprint: boolean;
    stopOnContact: boolean;
  };
  simVehicle: {
    active: boolean;
    id: string;
    category: VehicleCategory;
    label: string;
    color: string;
    x: number;
    z: number;
    yaw: number;
    speed: number;
    targetSpeed: number;
    maxRunSec: number;
    hitTriggered: boolean;
    postHitTimer: number;
  };
  npcTargetId: string | null;
}

export interface TrafficSimStats {
  activeTrafficCount: number;
  pooledTrafficTotal: number;
  stoppedAtSignalCount: number;
  stoppedForObstacleCount: number;
  recoveryCount: number;
  collisionCount: number;
  nearbyVehicleCount: number;
  activeDriverCount?: number;
  movingWithoutDriverCount?: number;
}

export interface NpcSimStats {
  totalSpawned: number;
  activeCount: number;
  midCount: number;
  culledCount: number;
  nearbyCount: number;
  policePatrolCount: number;
  nearestNpcId: string | null;
  nearestNpcName: string;
  nearestNpcBehavior: NpcBehaviorState;
  simDistanceActive: number;
  simDistanceMid: number;
}

export interface WorldDisturbance {
  x: number;
  z: number;
  radius: number;
  kind: 'noise' | 'speed' | 'confrontation' | 'test';
  expiresAt: number;
}

export const liveWorld = {
  playerPos: { x: -4, y: 0, z: 7.5 } as Vec3,
  playerYaw: 0, // radians, 0 faces -Z (north toward tea stall & road)
  playerSpeed: 0,
  playerGrounded: true,
  playerImpactLeanTimer: 0,
  playerKnockdownTimer: 0,
  playerRecoverTimer: 0,
  playerStumbleTimer: 0,

  bikePos: { x: 4.5, y: 0, z: 6.2 } as Vec3,
  bikeYaw: -Math.PI * 0.5, // parked facing east along the road shoulder
  bikeSpeed: 0, // signed m/s
  bikeSpeedKmh: 0,
  bikeGear: 'N',
  bikeSteer: 0,
  bikeLean: 0,

  /** Active driven vehicle telemetry (shared with HUD speedometer & F2 panel) */
  activeVehicleId: null as string | null,
  activeVehicleCategory: 'motorcycle' as VehicleCategory,
  activeVehicleHealth: 100,
  activeVehicleMaxHealth: 100,
  activeEngineOn: true,
  vehicles: {} as Record<string, LiveVehicleState>,
  ejectedDrivers: [] as EjectedDriverEntity[],
  contactStats: {
    parkedCollidersActive: 0,
    trafficCollidersActive: 0,
    npcCollidersActive: 0,
    playerContacts: 0,
    stumblesTriggered: 0,
    knockdownsTriggered: 0,
    rapierEventsReceived: 0,
  } as ContactTelemetryStats,
  collisionDiag: {
    source: 'none',
    bodyType: 'none',
    preContactSpeed: 0,
    normalClosingSpeed: 0,
    eventCount: 0,
    rapierEventCount: 0,
    reaction: 'none',
    poseMode: 'idle',
    torsoTiltDeg: 0,
    inputLocked: false,
    lastHitAt: null,
    fallStartedAt: null,
    recoverStartedAt: null,
    restoredAt: null,
  } as CollisionDiagState,
  collisionLab: {
    activeScenario: null,
    elapsedSec: 0,
    restorePos: null,
    restoreYaw: 0,
    autoMove: {
      active: false,
      dirX: 0,
      dirZ: -1,
      sprint: false,
      stopOnContact: true,
    },
    simVehicle: {
      active: false,
      id: 'lab_sim_sedan',
      category: 'sedan',
      label: 'QA Test Sedan',
      color: '#7c2b26',
      x: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      targetSpeed: 0,
      maxRunSec: 3.5,
      hitTriggered: false,
      postHitTimer: 0,
    },
    npcTargetId: null,
  } as CollisionLabState,
  trafficPositions: [] as Array<{ id: string; x: number; z: number; yaw: number; category: VehicleCategory; color: string; stopped: boolean }>,
  trafficStats: {
    activeTrafficCount: 0,
    pooledTrafficTotal: 18,
    stoppedAtSignalCount: 0,
    stoppedForObstacleCount: 0,
    recoveryCount: 0,
    collisionCount: 0,
    nearbyVehicleCount: 0,
  } as TrafficSimStats,

  cameraYaw: 0,
  cameraPitch: 0.22,
  cameraShake: 0,

  inVehicle: false,
  talkingNpcId: null as string | null,
  activeMarkerPos: null as Vec3 | null,
  /** Optional player-placed local map waypoint (transient, never alters Save v2 schema) */
  customWaypoint: null as { x: number; z: number; label: string } | null,

  npcs: {} as Record<string, LiveNpcState>,
  npcStats: {
    totalSpawned: 0,
    activeCount: 0,
    midCount: 0,
    culledCount: 0,
    nearbyCount: 0,
    policePatrolCount: 0,
    nearestNpcId: null,
    nearestNpcName: '—',
    nearestNpcBehavior: 'idle',
    simDistanceActive: 48,
    simDistanceMid: 135,
  } as NpcSimStats,
  ambientSubtitle: null as AmbientSubtitle | null,
  activeDisturbance: null as WorldDisturbance | null,

  /** Optional one-shot teleport signal consumed by physics bodies */
  pendingPlayerTeleport: null as { pos: Vec3; yaw: number } | null,
  pendingBikeTeleport: null as { pos: Vec3; yaw: number } | null,

  /** Dust burst trigger coordinates consumed by scene particle pool */
  dustPulse: 0,
  dustOrigin: { x: 0, y: 0, z: 0 } as Vec3,

  /** Combat visual effects (consumed by CombatEffects.tsx) */
  muzzleFlash: { active: false, x: 0, y: 0, z: 0, expiresAt: 0 },
  tracers: [] as LiveTracer[],
  playerKnockback: { x: 0, z: 0 },
  pendingArrestTeleport: false,

  /** Milestone 4 Police pursuit & roadblock pools */
  policeUnits: [] as LivePoliceUnit[],
  roadblocks: [] as LiveRoadblock[],
  combatStats: {
    equippedWeaponId: 'fists',
    ammoInMag: 0,
    reserveAmmo: 0,
    condition: 100,
    stamina: 100,
    blocking: false,
    dodging: false,
    reloading: false,
    reloadProgress: 0,
    activeCombatNpcCount: 0,
    hostileNpcCount: 0,
    surrenderedNpcCount: 0,
    coverNpcCount: 0,
    shotsFired: 0,
    hitsLanded: 0,
  } as CombatTelemetry,
  policeStats: {
    wantedLevel: 0,
    wantedHeat: 0,
    suspicion: 0,
    phase: 'calm',
    searchTimerSec: 0,
    arrestProgress: 0,
    activePursuitVehicles: 0,
    activeRoadblocks: 0,
    evidenceCount: 0,
    totalCrimes: 0,
    arrests: 0,
    escapes: 0,
    districtHostility: 0,
    tripathiRep: 0,
    shuklaRep: 0,
  } as PoliceCrimeTelemetry,

  /** Lightweight perf telemetry updated every 500ms (zero React re-renders) */
  fps: 0,
  frameMs: 0,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  shaderPrograms: 0,
  cachedMaterials: 0,
  cachedGeometries: 0,
  activeTier: 'balanced',
  activeDpr: 1,
  webglRenderer: '',
};

export function resetLiveWorldPositions(
  playerPos: Vec3,
  playerYaw: number,
  bikePos: Vec3,
  bikeYaw: number,
) {
  liveWorld.playerPos.x = playerPos.x;
  liveWorld.playerPos.y = playerPos.y;
  liveWorld.playerPos.z = playerPos.z;
  liveWorld.playerYaw = playerYaw;
  liveWorld.cameraYaw = playerYaw;
  liveWorld.playerSpeed = 0;

  liveWorld.bikePos.x = bikePos.x;
  liveWorld.bikePos.y = bikePos.y;
  liveWorld.bikePos.z = bikePos.z;
  liveWorld.bikeYaw = bikeYaw;
  liveWorld.bikeSpeed = 0;
  liveWorld.bikeSpeedKmh = 0;
  liveWorld.bikeGear = 'N';
  liveWorld.bikeSteer = 0;
  liveWorld.bikeLean = 0;

  liveWorld.pendingPlayerTeleport = { pos: { ...playerPos }, yaw: playerYaw };
  liveWorld.pendingBikeTeleport = { pos: { ...bikePos }, yaw: bikeYaw };
}
