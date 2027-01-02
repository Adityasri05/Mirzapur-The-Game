import {isPointInWater,isPointOnRoad} from '../world/roadNetwork';
import {blockedByCraft,vehicleProps,insideVehicle} from '../world/transportBodies';
import { VEHICLE_SPECS } from '../data/vehicles';
import { OPEN_WORLD_NPCS } from '../data/npcPopulation';
import type {
  CombatProfile,
  GangFaction,
  NpcBehaviorState,
  NpcDefinition,
  NpcScheduleBlock,
  NpcSimZone,
  WeaponId,
} from '../types/game';
import { computeContactReaction, type ContactReactionKind } from '../engine/physicsGroups';
import { worldSpatialGrid } from '../world/spatialHash';
import { getDistrictAt } from '../world/worldConfig';
import { crimeSystem, getWantedResponseConfig, type WitnessCandidate } from './crimeSystem';
import { liveWorld } from './liveWorld';
import { seatRegistry } from './seatRegistry';

/**
 * Distance-based simulation radii tuned for 16 GB RAM & Intel integrated graphics.
 * - <= 48m: active zone (full steering, avoidance, reactions, combat AI, ambient chatter)
 * - <= 135m: mid zone (coarse 2 Hz waypoint/schedule advancement, throttled animation)
 * - > 135m: culled zone (paused simulation, hidden from rendering)
 */
export const NPC_SIM_ACTIVE_RADIUS = 48;
export const NPC_SIM_MID_RADIUS = 135;
export const NPC_NEARBY_RADIUS = 14;
export const NPC_MAX_ACTIVE_AI = 28;
export const NPC_MAX_ACTIVE_COMBAT = 6;

export interface NpcRuntimeRecord {
  stroll?: NpcDefinition['position'][];
  retaliation: number;
  swing: number;
  def: NpcDefinition;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wpIndex: number;
  behavior: NpcBehaviorState;
  zone: NpcSimZone;
  visible: boolean;
  moving: boolean;
  alertTimer: number;
  fleeTimer: number;
  midAccum: number;
  chatterCooldown: number;
  distSqToPlayer: number;
  // Milestone 4 gang/combat/police fields
  faction: GangFaction;
  combatProfile: CombatProfile;
  weaponId: WeaponId;
  health: number;
  maxHealth: number;
  awareness: number; // 0..100
  hostile: boolean;
  surrendered: boolean;
  inCover: boolean;
  defeated: boolean;
  respawnTimer: number;
  attackCooldown: number;
  hitStunTimer: number;
  knockdownTimer: number;
  recoverTimer: number;
  knockbackVx: number;
  knockbackVz: number;
  // Real seat anchor reservation lifecycle (zero midair sitting!)
  seatAnchorId: string | null;
  seatHeight: number | null;
  sitTransitionTimer: number;
}

export interface EnemyStrikeEvent {
  npcId: string;
  faction: GangFaction;
  weaponId: WeaponId;
  damage: number;
  isRanged: boolean;
  fromX: number;
  fromZ: number;
}

export function inferNpcFaction(def: NpcDefinition): GangFaction {
  if (def.faction) return def.faction;
  if (def.isPolicePatrol || def.roleCategory === 'police') return 'police';
  if (def.isGuard) {
    if (def.districtId === 'industrial_yards' || def.districtId === 'highway_corridor') {
      return 'shukla';
    }
    return 'tripathi';
  }
  const lower = `${def.id} ${def.name} ${def.role}`.toLowerCase();
  if (lower.includes('shukla') || lower.includes('rati')) return 'shukla';
  if (lower.includes('tripathi') || lower.includes('kaleen') || lower.includes('munna') || lower.includes('maqbool')) {
    return 'tripathi';
  }
  if (def.roleCategory === 'shopkeeper' || def.roleCategory === 'mechanic') return 'local_bazaar';
  return 'civilian';
}

export function inferCombatProfile(def: NpcDefinition, faction: GangFaction): CombatProfile {
  if (def.combatProfile) return def.combatProfile;
  if (faction === 'police') return 'police';
  if (def.isGuard) {
    return faction === 'tripathi' ? 'defensive_bodyguard' : 'armed_guard';
  }
  const lower = `${def.id} ${def.role}`.toLowerCase();
  if (lower.includes('enforcer') || lower.includes('tough') || lower.includes('hench')) {
    return 'aggressive';
  }
  return 'civilian';
}

function inferNpcWeapon(def: NpcDefinition, profile: CombatProfile): WeaponId {
  if (def.weaponId) return def.weaponId;
  if (profile === 'police') return 'lathi';
  if (profile === 'armed_guard') return 'country_pistol';
  if (profile === 'defensive_bodyguard') return 'revolver';
  if (profile === 'aggressive') return 'iron_rod';
  return 'fists';
}

function inferMaxHealth(def: NpcDefinition, profile: CombatProfile): number {
  if (def.maxHealth) return def.maxHealth;
  switch (profile) {
    case 'defensive_bodyguard':
      return 125;
    case 'armed_guard':
      return 100;
    case 'police':
      return 95;
    case 'aggressive':
      return 90;
    default:
      return 55;
  }
}

function wrapHourMatch(hour: number, startHour: number, endHour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  if (startHour === 0 && endHour === 24) return true;
  if (startHour < endHour) return h >= startHour && h < endHour;
  return h >= startHour || h < endHour;
}

export function resolveActiveSchedule(def: NpcDefinition, hour: number): NpcScheduleBlock | null {
  if (!def.schedule || def.schedule.length === 0) return null;
  for (let i = 0; i < def.schedule.length; i++) {
    const blk = def.schedule[i];
    if (wrapHourMatch(hour, blk.startHour, blk.endHour)) {
      return blk;
    }
  }
  return def.schedule[0];
}

function shortestYawDelta(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function smoothTurn(current: number, target: number, rate: number, dt: number): number {
  return current + shortestYawDelta(current, target) * (1 - Math.exp(-rate * dt));
}

// Resolve the walking footprint against parked vehicles without adding
// dynamic bodies to the building grid or blocking the player's own car.
export function parkedVehicleAt(x:number,z:number) {
  for (const id in liveWorld.vehicles) {
    const v=liveWorld.vehicles[id];
    if (!v.visible || Math.abs(v.speed)>.2 || (liveWorld.inVehicle && id===liveWorld.activeVehicleId)) continue;
    const dx=x-v.x, dz=z-v.z;
    if (Math.abs(dx)>6 || Math.abs(dz)>6) continue;
    const spec=VEHICLE_SPECS[v.category];
    const c=Math.cos(v.yaw), s=Math.sin(v.yaw);
    if (Math.abs(dx*c-dz*s)<spec.width/2+.36 && Math.abs(dx*s+dz*c)<spec.length/2+.36) return v;
  }
  return null;
}

function canMoveTo(nx: number, nz: number): boolean {
  if(nx*nx+nz*nz>=1110*1110)return false;
  if(worldSpatialGrid.queryPoint(nx,nz,.42)||blockedByCraft(nx,nz))return false;
  for(const v of liveWorld.trafficPositions)if(insideVehicle(nx,nz,v))return false;
  for(const v of vehicleProps)if(insideVehicle(nx,nz,v))return false;
  return true;
}

/**
 * Pure TypeScript NPC, Gang Warfare & Patrol Police AI Engine.
 * Decoupled from React/Three.js so it can be unit-tested in Node with zero WebGL.
 */
export class NpcSimulationEngine {
  readonly records: NpcRuntimeRecord[] = [];
  readonly byId = new Map<string, NpcRuntimeRecord>();
  private duel: {a:NpcRuntimeRecord;b:NpcRuntimeRecord;time:number;turn:number} | null = null;
  private nextDuel = 15;
  private walkingTime = 0;

  provoke(rec:NpcRuntimeRecord) {
    if (rec.defeated || rec.surrendered || rec.hostile || !rec.visible || rec.def.id===liveWorld.talkingNpcId) return;
    if (rec.seatAnchorId) {
      seatRegistry.releaseSeat(rec.def.id);
      rec.seatAnchorId=null;
      rec.seatHeight=null;
      rec.y=0;
    }
    // Consistent temperament across reloads. A person hit by a vehicle
    // seeks safety instead of fighting a moving car.
    const civilian=rec.combatProfile==='civilian';
    const cautious=civilian && (liveWorld.inVehicle || rec.def.appearance?.ageGroup==='senior' ||
      /^(shift_|crosswalk_)/.test(rec.def.id));
    if(cautious){
      const help=rec.def.id.startsWith('crosswalk_') || rec.def.appearance?.ageGroup==='senior';
      rec.fleeTimer=help?7:5;
      rec.behavior='flee';
      liveWorld.ambientSubtitle={npcId:rec.def.id,speaker:rec.def.name,
        text:help?'अरे भइया, ज़रा मदद करो!':'हटो, गाड़ी से दूर रहो!',expiresAt:performance.now()*.001+3};
      return;
    }
    rec.hostile=true;
    rec.retaliation=12;
    rec.attackCooldown=.85;
    rec.fleeTimer=0;
    liveWorld.ambientSubtitle={npcId:rec.def.id,speaker:rec.def.name,
      text:'देख के चलो! धक्का क्यों दिया?',expiresAt:performance.now()*.001+2.5};
  }

  // One local dispute at a time. Never use the player damage or crime path here.
  private stepDispute(dt:number, px:number,pz:number,allowed:boolean,now:number) {
    if (!allowed) {this.duel=null;return}
    if (!this.duel) {
      this.nextDuel-=dt;
      if (this.nextDuel>0) return;
      this.nextDuel=4;
      const walkers=this.records.filter(r=>r.zone==='active' && r.visible && !r.defeated &&
        !r.surrendered && !r.hostile && !r.fleeTimer && !r.knockdownTimer && !r.recoverTimer &&
        r.behavior==='walk' && r.def.roleCategory==='pedestrian' && r.combatProfile==='civilian' &&
        r.distSqToPlayer<22*22 && r.health>24);
      for (const a of walkers) {
        const b=walkers.find(r=>r!==a && Math.hypot(a.x-r.x,a.z-r.z)<4 &&
          worldSpatialGrid.raycastSegment(a.x,1,a.z,r.x,1,r.z,.2)>.95);
        if (!b) continue;
        this.duel={a,b,time:0,turn:0};
        this.nextDuel=48+Math.random()*47;
        liveWorld.ambientSubtitle={npcId:a.def.id,speaker:a.def.name,text:'Arre! Pehle meri baat suno!',expiresAt:now+2};
        break;
      }
    }
    const d=this.duel;
    if(!d)return;
    const {a,b}=d;
    d.time+=dt;
    if(d.time>8 || [a,b].some(r=>r.hostile||r.defeated||!r.visible||r.knockdownTimer>0||
      r.hitStunTimer>.4||r.surrendered||Math.hypot(px-r.x,pz-r.z)>30)){
      this.duel=null;return;
    }
    const gap=Math.hypot(a.x-b.x,a.z-b.z);
    for(const r of [a,b]){
      const other=r===a?b:a;
      const dx=other.x-r.x,dz=other.z-r.z;
      r.behavior='combat';
      r.yaw=smoothTurn(r.yaw,Math.atan2(-dx,-dz),10,dt);
      const step=(gap>1.16?1.65:gap<.9?-1:0)*dt/Math.max(.01,gap);
      const x=r.x+dx*step,z=r.z+dz*step;
      r.moving=!!step && canMoveTo(x,z) && !parkedVehicleAt(x,z);
      if(r.moving){r.x=x;r.z=z}
    }
    if(gap<1.42 && d.time>1+d.turn*.98 &&
      worldSpatialGrid.raycastSegment(a.x,1,a.z,b.x,1,b.z,.2)>.95){
      const attacker=d.turn%2?b:a, target=attacker===a?b:a;
      attacker.swing=.49;
      target.hitStunTimer=.31;
      target.health=Math.max(1,target.health-4);
      if(++d.turn===5){target.knockdownTimer=1.35;this.duel=null}
    }
  }

  private chatterGlobalCooldown = 3.5;

  constructor(defs: NpcDefinition[] = OPEN_WORLD_NPCS) {
    this.reset(defs);
  }

  reset(defs: NpcDefinition[] = OPEN_WORLD_NPCS): void {
    this.duel = null;
    this.nextDuel = 15;
    this.walkingTime=0;
    this.records.length = 0;
    this.byId.clear();
    this.chatterGlobalCooldown = 3.5;
    seatRegistry.resetOccupancy();

    for (let i = 0; i < defs.length; i++) {
      const def = defs[i];
      const faction = inferNpcFaction(def);
      const combatProfile = inferCombatProfile(def, faction);
      const weaponId = inferNpcWeapon(def, combatProfile);
      const maxHealth = inferMaxHealth(def, combatProfile);
      const rec: NpcRuntimeRecord = {
        retaliation: 0, swing: 0,
        def,
        x: def.position.x,
        y: def.position.y,
        z: def.position.z,
        yaw: def.rotationY,
        wpIndex: 0,
        behavior: def.defaultBehavior === 'sit' ? 'idle' : (def.defaultBehavior ?? 'idle'),
        zone: 'culled',
        visible: false,
        moving: false,
        alertTimer: 0,
        fleeTimer: 0,
        midAccum: (i % 5) * 0.1,
        chatterCooldown: 6 + (i % 7) * 2.2,
        distSqToPlayer: Infinity,
        faction,
        combatProfile,
        weaponId,
        health: maxHealth,
        maxHealth,
        awareness: 0,
        hostile: false,
        surrendered: false,
        inCover: false,
        defeated: false,
        respawnTimer: 0,
        attackCooldown: 0.6 + (i % 4) * 0.25,
        hitStunTimer: 0,
        knockdownTimer: 0,
        recoverTimer: 0,
        knockbackVx: 0,
        knockbackVz: 0,
        seatAnchorId: null,
        seatHeight: null,
        sitTransitionTimer: 0,
      };
      this.records.push(rec);
      this.byId.set(def.id, rec);
      this.writeLive(rec);
    }
    this.syncStats();
  }

  triggerDisturbance(
    x: number,
    z: number,
    radius = 24,
    kind: 'noise' | 'speed' | 'confrontation' | 'test' = 'noise',
    durationSec = 7.0,
    nowSec = performance.now() * 0.001,
  ): void {
    liveWorld.activeDisturbance = {
      x,
      z,
      radius,
      kind,
      expiresAt: nowSec + durationSec,
    };
  }

  clearDisturbance(): void {
    liveWorld.activeDisturbance = null;
  }

  getWitnessCandidates(): WitnessCandidate[] {
    const out: WitnessCandidate[] = [];
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i];
      if (r.defeated || r.surrendered || !r.visible) continue;
      out.push({
        id: r.def.id,
        x: r.x,
        z: r.z,
        isPolice: r.faction === 'police',
        isCivilian: r.combatProfile === 'civilian',
        visible: r.visible,
      });
    }
    return out;
  }

  getPoliceObservers(): Array<{ x: number; z: number; range: number; canArrest: boolean }> {
    const out: Array<{ x: number; z: number; range: number; canArrest: boolean }> = [];
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i];
      if (r.faction !== 'police' || r.defeated) continue;
      out.push({ x: r.x, z: r.z, range: 34, canArrest: true });
    }
    return out;
  }

  /**
   * Coordinates same-faction allies within radius when a gang member is attacked or threatened.
   */
  alertFactionAllies(
    faction: GangFaction,
    srcX: number,
    srcZ: number,
    radius = 22,
    excludeId?: string,
  ): number {
    if (faction === 'civilian') return 0;
    let alerted = 0;
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i];
      if (r.defeated || r.surrendered || r.faction !== faction || r.def.id === excludeId) continue;
      if (Math.hypot(r.x - srcX, r.z - srcZ) <= radius) {
        r.awareness = 100;
        r.hostile = true;
        r.alertTimer = Math.max(r.alertTimer, 10.0);
        this.writeLive(r);
        alerted++;
      }
    }
    return alerted;
  }

  /**
   * Applies player melee or firearm damage, knockback, hitstun, surrender chance, and gang reaction.
   */
  applyDamageToNpc(
    npcId: string,
    damage: number,
    attackerX: number,
    attackerZ: number,
    knockbackStrength: number,
  ): {
    hit: boolean;
    defeated: boolean;
    surrendered: boolean;
    faction?: GangFaction;
    alliesAlerted: number;
  } {
    const rec = this.byId.get(npcId);
    if (!rec || rec.defeated) {
      return { hit: false, defeated: false, surrendered: false, alliesAlerted: 0 };
    }

    rec.health = Math.max(0, rec.health - damage);
    rec.awareness = 100;
    rec.hitStunTimer = 0.28;
    if (rec.health>0 && knockbackStrength>=3 && rec.recoverTimer<=0 && rec.knockdownTimer<=0) {
      if(rec.seatAnchorId){
        seatRegistry.releaseSeat(npcId);
        rec.seatAnchorId=null;
        rec.seatHeight=null;
        rec.y=0;
      }
      rec.knockdownTimer=Math.min(1.6,.65+knockbackStrength*.12);
      rec.moving=false;
      rec.hitStunTimer=0;
    }

    const dx = rec.x - attackerX;
    const dz = rec.z - attackerZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    rec.knockbackVx = (dx / len) * knockbackStrength;
    rec.knockbackVz = (dz / len) * knockbackStrength;

    let defeated = false;
    let surrendered = false;
    let alliesAlerted = 0;

    if (rec.health <= 0) {
      rec.defeated = true;
      rec.hostile = false;
      rec.surrendered = false;
      rec.visible = false;
      rec.moving = false;
      rec.respawnTimer = 45.0;
      defeated = true;
      alliesAlerted = this.alertFactionAllies(rec.faction, rec.x, rec.z, 26, rec.def.id);
    } else if (rec.combatProfile === 'civilian' && !rec.retaliation) {
      if (rec.health < rec.maxHealth * 0.6) {
        rec.surrendered = true;
        rec.behavior = 'surrender';
        surrendered = true;
      } else {
        rec.fleeTimer = 5.5;
        rec.behavior = 'flee';
      }
    } else {
      // Aggressive/guard/police fight back and rally nearby allies
      if (rec.combatProfile === 'aggressive' && rec.health <= rec.maxHealth * 0.28) {
        rec.surrendered = true;
        rec.hostile = false;
        rec.behavior = 'surrender';
        surrendered = true;
      } else {
        rec.hostile = true;
        rec.alertTimer = 14.0;
        alliesAlerted = this.alertFactionAllies(rec.faction, rec.x, rec.z, 22, rec.def.id);
      }
    }

    this.writeLive(rec);
    return { hit: true, defeated, surrendered, faction: rec.faction, alliesAlerted };
  }

  /**
   * Applies proportional physical vehicle or sprint-collision contact reaction to an NPC.
   * Cleanly releases reserved furniture seats if knocked down and animates stumble -> knockdown -> recover.
   */
  applyPhysicalImpactToNpc(
    npcId: string,
    closingSpeedMs: number,
    hitterX: number,
    hitterZ: number,
    hitterMassKg = 1200,
  ): { reacted: boolean; kind: ContactReactionKind } {
    const rec = this.byId.get(npcId);
    if (!rec || rec.defeated || rec.knockdownTimer > 0.15) {
      return { reacted: false, kind: 'none' };
    }
    const reaction = computeContactReaction(closingSpeedMs, hitterMassKg, 72);
    if (reaction.kind === 'none') {
      return { reacted: false, kind: 'none' };
    }

    const dx = rec.x - hitterX;
    const dz = rec.z - hitterZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    rec.knockbackVx = (dx / len) * reaction.pushSpeedMs;
    rec.knockbackVz = (dz / len) * reaction.pushSpeedMs;

    if (rec.seatAnchorId) {
      seatRegistry.releaseSeat(rec.def.id);
      rec.seatAnchorId = null;
      rec.seatHeight = null;
      rec.y = 0;
    }

    if (reaction.kind === 'knockdown') {
      rec.knockdownTimer = reaction.knockdownSec;
      rec.recoverTimer = 0;
      rec.hitStunTimer = 0;
      rec.moving = false;
      liveWorld.contactStats.knockdownsTriggered += 1;
    } else {
      rec.hitStunTimer = Math.max(rec.hitStunTimer, reaction.stumbleSec);
      liveWorld.contactStats.stumblesTriggered += 1;
    }

    if (rec.combatProfile === 'civilian') {
      rec.fleeTimer = Math.max(rec.fleeTimer, 5.0);
    } else {
      rec.awareness = 100;
      rec.alertTimer = Math.max(rec.alertTimer, 6.0);
    }

    this.writeLive(rec);
    return { reacted: true, kind: reaction.kind };
  }

  /**
   * Advances all NPCs using distance-based zoning, day/night schedules,
   * gang warfare AI, cover-seeking, surrender, and 5-star police patrol response.
   */
  step(
    rawDt: number,
    gameHour: number,
    wantedLevel: number,
    playerX: number,
    playerZ: number,
    talkingNpcId: string | null,
    nowSec = performance.now() * 0.001,
    onEnemyStrike?: (ev: EnemyStrikeEvent) => void,
  ): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    const activeSq = NPC_SIM_ACTIVE_RADIUS * NPC_SIM_ACTIVE_RADIUS;
    const midSq = NPC_SIM_MID_RADIUS * NPC_SIM_MID_RADIUS;
    const nearbySq = NPC_NEARBY_RADIUS * NPC_NEARBY_RADIUS;
    const wantedCfg = getWantedResponseConfig(wantedLevel);

    let distEvent = liveWorld.activeDisturbance;
    if (distEvent && nowSec >= distEvent.expiresAt) {
      liveWorld.activeDisturbance = null;
      distEvent = null;
    }

    this.walkingTime+=dt;
    this.stepDispute(dt,playerX,playerZ,!wantedLevel && !talkingNpcId && !distEvent,nowSec);
    let activeCount = 0;
    let midCount = 0;
    let culledCount = 0;
    let nearbyCount = 0;
    let policePatrolCount = 0;
    let activeCombatNpcCount = 0;
    let hostileNpcCount = 0;
    let surrenderedNpcCount = 0;
    let coverNpcCount = 0;
    let nearestDistSq = Infinity;
    let nearestRec: NpcRuntimeRecord | null = null;

    this.chatterGlobalCooldown = Math.max(0, this.chatterGlobalCooldown - dt);
    if (liveWorld.ambientSubtitle && nowSec >= liveWorld.ambientSubtitle.expiresAt) {
      liveWorld.ambientSubtitle = null;
    }

    for (let i = 0; i < this.records.length; i++) {
      const rec = this.records[i];
      const def = rec.def;
      rec.swing=Math.max(0,rec.swing-dt);
      if(rec.retaliation>0){
        rec.retaliation=Math.max(0,rec.retaliation-dt);
        if(!rec.retaliation || Math.hypot(playerX-rec.x,playerZ-rec.z)>18 || rec.surrendered || rec.defeated){
          rec.retaliation=0;
          rec.hostile=false;
        }
      }

      // Handle defeated NPC respawn once far from player
      if (rec.defeated) {
        rec.respawnTimer = Math.max(0, rec.respawnTimer - dt);
        const dp = Math.hypot(playerX - def.position.x, playerZ - def.position.z);
        if (rec.respawnTimer <= 0 && dp > 36) {
          rec.defeated = false;
          rec.health = rec.maxHealth;
          rec.x = def.position.x;
          rec.z = def.position.z;
          rec.hostile = false;
          rec.surrendered = false;
          rec.awareness = 0;
          rec.behavior = def.defaultBehavior ?? 'idle';
        }
        rec.visible = false;
        rec.moving = false;
        this.writeLive(rec);
        continue;
      }

      const dxp = playerX - rec.x;
      const dzp = playerZ - rec.z;
      const distSq = dxp * dxp + dzp * dzp;
      const distToPlayer = Math.sqrt(distSq);
      rec.distSqToPlayer = distSq;

      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearestRec = rec;
      }
      if (distSq <= nearbySq) nearbyCount++;

      // Distance zoning with Intel iGPU active cap
      let nextZone: NpcSimZone;
      if (distSq <= activeSq && activeCount < NPC_MAX_ACTIVE_AI) {
        nextZone = 'active';
        activeCount++;
      } else if (distSq <= midSq) {
        nextZone = 'mid';
        midCount++;
      } else {
        nextZone = 'culled';
        culledCount++;
      }
      // Stable distant walkers have no render or contact consumers. Their
      // schedule is resolved from the clock as soon as they re-enter range.
      if (nextZone==='culled' && rec.zone==='culled' && !rec.visible && !rec.hostile &&
          !rec.knockdownTimer && !rec.recoverTimer && !rec.seatAnchorId && !rec.retaliation &&
          def.id!==talkingNpcId && def.roleCategory==='pedestrian' && !liveWorld.collisionLab.activeScenario) continue;
      rec.zone = nextZone;

      // Talking NPC stays stationary & visible facing player (releases seat cleanly to converse)
      if (talkingNpcId === def.id) {
        if (rec.seatAnchorId) {
          seatRegistry.releaseSeat(def.id);
          rec.seatAnchorId = null;
          rec.seatHeight = null;
        }
        rec.zone = 'active';
        rec.visible = true;
        rec.moving = false;
        rec.behavior = 'talk';
        rec.yaw = smoothTurn(rec.yaw, Math.atan2(-dxp, -dzp), 8, dt);
        this.writeLive(rec);
        continue;
      }

      if (
        liveWorld.collisionLab.activeScenario === 'npc_contact' &&
        liveWorld.collisionLab.npcTargetId === def.id &&
        !liveWorld.collisionLab.simVehicle.hitTriggered &&
        rec.knockdownTimer <= 0 &&
        rec.recoverTimer <= 0
      ) {
        rec.behavior = 'idle';
        rec.moving = false;
        rec.visible = true;
        this.writeLive(rec);
        continue;
      }

      // Knockdown -> stand-up recovery -> normal AI
      if (rec.knockdownTimer > 0) {
        rec.knockdownTimer = Math.max(0, rec.knockdownTimer - dt);
        const kx = rec.x + rec.knockbackVx * dt;
        const kz = rec.z + rec.knockbackVz * dt;
        if (canMoveTo(kx, kz)) {
          rec.x = kx;
          rec.z = kz;
        }
        rec.knockbackVx *= Math.exp(-7 * dt);
        rec.knockbackVz *= Math.exp(-7 * dt);
        rec.moving = false;
        if (rec.knockdownTimer <= 0) {
          rec.recoverTimer = 0.65;
        }
        this.writeLive(rec);
        continue;
      }

      if (rec.recoverTimer > 0) {
        rec.recoverTimer = Math.max(0, rec.recoverTimer - dt);
        rec.moving = false;
        this.writeLive(rec);
        continue;
      }

      // Hitstun knockback damping (respects buildings)
      if (rec.hitStunTimer > 0) {
        rec.hitStunTimer = Math.max(0, rec.hitStunTimer - dt);
        const kx = rec.x + rec.knockbackVx * dt;
        const kz = rec.z + rec.knockbackVz * dt;
        if (canMoveTo(kx, kz)) {
          rec.x = kx;
          rec.z = kz;
        }
        rec.knockbackVx *= Math.exp(-9 * dt);
        rec.knockbackVz *= Math.exp(-9 * dt);
      }

      // Resolve schedule
      const sched = resolveActiveSchedule(def, gameHour);
      let schedBehavior = sched?.behavior ?? def.defaultBehavior ?? 'idle';
      // Short breaks near a workplace keep mission contacts within reach of their markers.
      const anchor=sched?.anchor??def.position;
      const onBreak=def.id!=='npc_chaiwala' && nextZone!=='culled' && (schedBehavior==='idle' || schedBehavior==='work') &&
        (this.walkingTime+i*7)%36<14 && !rec.hostile && !rec.seatAnchorId;
      if(onBreak && (!rec.stroll || (rec.stroll.length && rec.stroll[1]!==anchor))){
        rec.stroll=[];
        for(let k=0;k<8;k++){
          const angle=(i+k)*Math.PI/4;
          const x=anchor.x+Math.cos(angle)*2.4,z=anchor.z+Math.sin(angle)*2.4;
          if(!canMoveTo(x,z)||parkedVehicleAt(x,z)||isPointOnRoad(x,z,.25)||isPointInWater(x,z,0))continue;
          if(worldSpatialGrid.raycastSegment(anchor.x,1,anchor.z,x,1,z,.42)<1)continue;
          rec.stroll.push({x,y:0,z},anchor);
          if(rec.stroll.length===4)break;
        }
      }
      const strolling=onBreak && !!rec.stroll?.length;
      if(strolling)schedBehavior='walk';
      if (schedBehavior === 'indoor' && !rec.hostile && wantedLevel === 0) {
        if (rec.seatAnchorId) {
          seatRegistry.releaseSeat(def.id);
          rec.seatAnchorId = null;
          rec.seatHeight = null;
        }
        rec.behavior = 'indoor';
        rec.visible = false;
        rec.moving = false;
        if (sched?.anchor) {
          rec.x = sched.anchor.x;
          rec.z = sched.anchor.z;
        }
        this.writeLive(rec);
        continue;
      }

      rec.visible = nextZone !== 'culled';
      if (nextZone === 'culled') {
        if (rec.seatAnchorId) {
          seatRegistry.releaseSeat(def.id);
          rec.seatAnchorId = null;
          rec.seatHeight = null;
        }
        if (rec.behavior === 'sit') rec.behavior = 'idle';
        rec.moving = false;
        rec.hostile = false;
        this.writeLive(rec);
        continue;
      }

      if (rec.faction === 'police') policePatrolCount++;
      if (rec.surrendered) surrenderedNpcCount++;
      if (rec.hostile) hostileNpcCount++;
      if (rec.inCover) coverNpcCount++;

      // Mid zone: coarse throttled tick at ~2 Hz
      let simDt = dt;
      if (nextZone === 'mid') {
        rec.midAccum += dt;
        if (rec.midAccum < 0.5) {
          this.writeLive(rec);
          continue;
        }
        simDt = rec.midAccum;
        rec.midAccum = 0;
      }

      // Surrendered NPC holds hands up until player leaves
      if (rec.surrendered) {
        rec.behavior = 'surrender';
        rec.moving = false;
        rec.yaw = smoothTurn(rec.yaw, Math.atan2(-dxp, -dzp), 6, simDt);
        if (distToPlayer > 28) {
          rec.surrendered = false;
          rec.awareness = 0;
        }
        this.writeLive(rec);
        continue;
      }

      if(this.duel && (rec===this.duel.a || rec===this.duel.b)){
        this.writeLive(rec);
        continue;
      }

      // Relationship & district-hostility-driven hostility check for gangs
      if (
        nextZone === 'active' &&
        (rec.faction === 'tripathi' || rec.faction === 'shukla') &&
        rec.combatProfile !== 'civilian' &&
        !rec.hostile
      ) {
        const rep = crimeSystem.gangReputation[rec.faction] ?? 0;
        const districtHost = crimeSystem.getDistrictHostility(getDistrictAt(rec.x, rec.z));
        if ((rep <= -40 || districtHost >= 65) && distToPlayer < 16) {
          rec.awareness = Math.min(100, rec.awareness + simDt * 60);
          if (rec.awareness >= 80) rec.hostile = true;
        } else {
          rec.awareness = Math.max(0, rec.awareness - simDt * 8);
        }
      }

      // Police dynamically become hostile during active wanted levels
      const isPolicePursuing =
        rec.faction === 'police' && wantedLevel > 0 && nextZone === 'active';

      // ---------------- COMBAT / COVER / ARREST AI (capped at NPC_MAX_ACTIVE_COMBAT) ----------------
      if ((rec.hostile || isPolicePursuing) && activeCombatNpcCount < NPC_MAX_ACTIVE_COMBAT && nextZone === 'active') {
        activeCombatNpcCount++;
        rec.attackCooldown = Math.max(0, rec.attackCooldown - simDt);

        const useFirearm = !rec.retaliation &&
          (rec.combatProfile === 'armed_guard' ||
            rec.combatProfile === 'defensive_bodyguard' ||
            (isPolicePursuing && wantedCfg.lethalForce)) &&
          (rec.weaponId === 'country_pistol' || rec.weaponId === 'revolver' || wantedCfg.lethalForce);

        const effectiveWeapon: WeaponId =
          rec.retaliation ? 'fists' : isPolicePursuing && wantedCfg.lethalForce ? 'revolver' : rec.weaponId;
        const preferCover =
          useFirearm && rec.health < rec.maxHealth * 0.45 && distToPlayer > 5.0;

        if (preferCover) {
          // Smoothly retreat toward nearby flank/cover opposite player
          const awayX = -dxp / Math.max(0.01, distToPlayer);
          const awayZ = -dzp / Math.max(0.01, distToPlayer);
          const stepDist = 2.6 * simDt;
          const cx = rec.x + awayX * stepDist;
          const cz = rec.z + awayZ * stepDist;
          rec.inCover = true;
          rec.behavior = 'cover';
          if (distToPlayer < 19.0 && canMoveTo(cx, cz)) {
            rec.x = cx;
            rec.z = cz;
            rec.moving = true;
          } else {
            rec.moving = false;
          }
          rec.yaw = smoothTurn(rec.yaw, Math.atan2(-dxp, -dzp), 8, simDt);
        } else {
          rec.inCover = false;
          rec.behavior =
            isPolicePursuing && !wantedCfg.lethalForce && distToPlayer < 4.0
              ? 'arrest'
              : crimeSystem.phase === 'searching' && isPolicePursuing
                ? 'search'
                : 'combat';

          const desiredGap = useFirearm ? 10.5 : 1.25;
          if (distToPlayer > desiredGap) {
            const spd = isPolicePursuing ? 3.4 + wantedLevel * 0.25 : 3.2;
            const ux = dxp / Math.max(0.01, distToPlayer);
            const uz = dzp / Math.max(0.01, distToPlayer);
            const nx = rec.x + ux * spd * simDt;
            const nz = rec.z + uz * spd * simDt;
            if (canMoveTo(nx, nz)) {
              rec.x = nx;
              rec.z = nz;
              rec.moving = true;
            } else if (canMoveTo(nx, rec.z)) {
              rec.x = nx;
              rec.moving = true;
            } else if (canMoveTo(rec.x, nz)) {
              rec.z = nz;
              rec.moving = true;
            } else {
              rec.moving = false;
            }
          } else {
            rec.moving = false;
          }
          rec.yaw = smoothTurn(rec.yaw, Math.atan2(-dxp, -dzp), 9, simDt);
        }

        // Execute attack when in range and cooldown elapsed (respects LOS for firearms)
        const maxAtkRange = useFirearm ? 24 : 1.65;
        if (rec.hitStunTimer <= 0 && rec.attackCooldown <= 0 && distToPlayer <= maxAtkRange) {
          const losClear =
            worldSpatialGrid.raycastSegment(rec.x, 1.4, rec.z, playerX, 1.2, playerZ, 0.25) > 0.78;
          if (losClear) {
            rec.swing=.5;
            rec.attackCooldown = useFirearm ? 1.45 : 1.05;
            const dmg = useFirearm ? (wantedLevel >= 4 ? 12 : 9) : rec.combatProfile === 'police' ? 7 : 10;
            onEnemyStrike?.({
              npcId: rec.def.id,
              faction: rec.faction,
              weaponId: effectiveWeapon,
              damage: dmg,
              isRanged: useFirearm,
              fromX: rec.x,
              fromZ: rec.z,
            });
          }
        }

        // De-escalate hostile NPC once player escapes far away
        if (!isPolicePursuing && distToPlayer > 42 && rec.alertTimer <= 0) {
          rec.hostile = false;
          rec.inCover = false;
          rec.awareness = Math.max(0, rec.awareness - simDt * 15);
        }
        rec.alertTimer = Math.max(0, rec.alertTimer - simDt);
        this.writeLive(rec);
        continue;
      }

      // ---------------- DISTURBANCE REACTION ----------------
      let reacting = false;
      const distSrcX = distEvent ? distEvent.x : wantedLevel > 0 ? playerX : 0;
      const distSrcZ = distEvent ? distEvent.z : wantedLevel > 0 ? playerZ : 0;
      const distRadius = distEvent ? distEvent.radius : wantedLevel > 0 ? 18 + wantedLevel * 6 : 0;

      if (distRadius > 0 && nextZone === 'active') {
        const dxd = rec.x - distSrcX;
        const dzd = rec.z - distSrcZ;
        const dDist = Math.hypot(dxd, dzd);

        if (dDist <= distRadius) {
          const isCivilian = rec.combatProfile === 'civilian';

          if (rec.faction === 'police') {
            const clearFrac = worldSpatialGrid.raycastSegment(
              rec.x,
              1.4,
              rec.z,
              distSrcX,
              1.2,
              distSrcZ,
              0.3,
            );
            if (clearFrac > 0.72 || dDist < 14) {
              rec.behavior = 'alert';
              rec.alertTimer = 4.0;
              rec.awareness = 100;
              reacting = true;
              if (dDist > 3.6) {
                const spd = 2.65;
                const ux = -dxd / Math.max(0.01, dDist);
                const uz = -dzd / Math.max(0.01, dDist);
                const nx = rec.x + ux * spd * simDt;
                const nz = rec.z + uz * spd * simDt;
                if (canMoveTo(nx, nz)) {
                  rec.x = nx;
                  rec.z = nz;
                  rec.moving = true;
                }
                rec.yaw = smoothTurn(rec.yaw, Math.atan2(-ux, -uz), 7, simDt);
              } else {
                rec.moving = false;
                rec.yaw = smoothTurn(rec.yaw, Math.atan2(dxd, dzd), 7, simDt);
              }
            }
          } else if (def.isGuard) {
            rec.behavior = 'alert';
            rec.alertTimer = 3.5;
            rec.moving = false;
            rec.yaw = smoothTurn(rec.yaw, Math.atan2(dxd, dzd), 6, simDt);
            reacting = true;
          } else if (isCivilian && distEvent) {
            rec.behavior = 'flee';
            rec.fleeTimer = 3.2;
            reacting = true;
            const len = Math.max(0.01, dDist);
            const ux = dxd / len;
            const uz = dzd / len;
            const spd = 3.25;
            const nx = rec.x + ux * spd * simDt;
            const nz = rec.z + uz * spd * simDt;
            if (canMoveTo(nx, nz)) {
              rec.x = nx;
              rec.z = nz;
              rec.moving = true;
            } else if (canMoveTo(nx, rec.z)) {
              rec.x = nx;
              rec.moving = true;
            } else if (canMoveTo(rec.x, nz)) {
              rec.z = nz;
              rec.moving = true;
            } else {
              rec.moving = false;
            }
            rec.yaw = smoothTurn(rec.yaw, Math.atan2(-ux, -uz), 8, simDt);
          }
        }
      }

      if (!reacting) {
        if (rec.alertTimer > 0) {
          rec.alertTimer = Math.max(0, rec.alertTimer - simDt);
          if (rec.alertTimer > 0) {
            rec.behavior = 'alert';
            rec.moving = false;
            this.writeLive(rec);
            continue;
          }
        }
        if (rec.fleeTimer > 0) {
          rec.fleeTimer = Math.max(0, rec.fleeTimer - simDt);
        }

        const activeWps = strolling ? rec.stroll : sched?.waypoints ?? def.waypoints;
        if ((schedBehavior === 'walk' || schedBehavior === 'patrol') && activeWps && activeWps.length > 1) {
          const idx = rec.wpIndex % activeWps.length;
          const target = activeWps[idx];
          const dx = target.x - rec.x;
          const dz = target.z - rec.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 0.45) {
            rec.wpIndex = (idx + 1) % activeWps.length;
            rec.moving = false;
          } else {
            const speed = strolling ? .88 : sched?.walkSpeed ?? def.walkSpeed ?? 1.45;
            let vx = dx / dist;
            let vz = dz / dist;

            if (nextZone === 'active') {
              const pDist = Math.hypot(rec.x - playerX, rec.z - playerZ);
              if (pDist > 0.05 && pDist < 1.45) {
                const push = (1.45 - pDist) * 1.5;
                vx += ((rec.x - playerX) / pDist) * push;
                vz += ((rec.z - playerZ) / pDist) * push;
              }
              // Lightweight boids separation + gentle crowd heading alignment
              for (let j = 0; j < this.records.length; j++) {
                if (j === i) continue;
                const other = this.records[j];
                if (other.zone !== 'active' || !other.visible) continue;
                const ox = rec.x - other.x;
                const oz = rec.z - other.z;
                if (Math.abs(ox)>=3.4 || Math.abs(oz)>=3.4) continue;
                const od = Math.hypot(ox, oz);
                if (od > 0.05 && od < 1.35) {
                  const push = (1.35 - od) * 1.15;
                  vx += (ox / od) * push;
                  vz += (oz / od) * push;
                } else if (od >= 1.35 && od < 3.4 && other.moving) {
                  const ohx = -Math.sin(other.yaw);
                  const ohz = -Math.cos(other.yaw);
                  if (ohx * vx + ohz * vz > 0.4) {
                    vx += ohx * 0.18;
                    vz += ohz * 0.18;
                  }
                }
              }
              const parked = parkedVehicleAt(rec.x+vx*1.2,rec.z+vz*1.2);
              if (parked) {
                // Pass along the nearest side, favouring the pavement at Main Chowk.
                if (Math.abs(dx)>Math.abs(dz)) {
                  vz += Math.abs(parked.z)<9 && Math.abs(parked.z)>6 ? Math.sign(parked.z)*1.65 : (rec.z>=parked.z?1.65:-1.65);
                } else vx += rec.x>=parked.x?1.65:-1.65;
              }
              // Active vehicle avoidance (moving traffic & police patrol units)
              for (let t = 0; t < liveWorld.trafficPositions.length; t++) {
                const tv = liveWorld.trafficPositions[t];
                const tx = rec.x - tv.x;
                const tz = rec.z - tv.z;
                const td = Math.hypot(tx, tz);
                if (td > 0.05 && td < 3.8) {
                  const push = (3.8 - td) * 1.65;
                  vx += (tx / td) * push;
                  vz += (tz / td) * push;
                }
              }
              for (let u = 0; u < liveWorld.policeUnits.length; u++) {
                const pu = liveWorld.policeUnits[u];
                if (!pu.active) continue;
                const tx = rec.x - pu.x;
                const tz = rec.z - pu.z;
                const td = Math.hypot(tx, tz);
                if (td > 0.05 && td < 4.0) {
                  const push = (4.0 - td) * 1.7;
                  vx += (tx / td) * push;
                  vz += (tz / td) * push;
                }
              }
              const vLen = Math.hypot(vx, vz) || 1;
              vx /= vLen;
              vz /= vLen;
            }

            const nx = rec.x + vx * speed * simDt;
            const nz = rec.z + vz * speed * simDt;
            if (parkedVehicleAt(nx,nz) && !parkedVehicleAt(rec.x,rec.z)) {
              rec.wpIndex = (idx+1) % activeWps.length;
              rec.moving = false;
            } else if (canMoveTo(nx, nz)) {
              rec.x = nx;
              rec.z = nz;
              rec.moving = true;
            } else if (Math.abs(vx)>.12 && canMoveTo(nx, rec.z) && !parkedVehicleAt(nx,rec.z)) {
              rec.x = nx;
              rec.moving = true;
            } else if (Math.abs(vz)>.12 && canMoveTo(rec.x, nz) && !parkedVehicleAt(rec.x,nz)) {
              rec.z = nz;
              rec.moving = true;
            } else {
              rec.wpIndex = (idx + 1) % activeWps.length;
              rec.moving = false;
            }
            rec.yaw = smoothTurn(rec.yaw, Math.atan2(-vx, -vz), 6, simDt);
          }
          rec.behavior = schedBehavior;
        } else if (schedBehavior === 'sit') {
          // Strict seat anchor lifecycle: NEVER sit without claiming a real unoccupied furniture anchor!
          rec.moving = false;
          const anchorX = sched?.anchor?.x ?? def.position.x;
          const anchorZ = sched?.anchor?.z ?? def.position.z;
          let seat = rec.seatAnchorId ? seatRegistry.getAnchor(rec.seatAnchorId) : null;
          if (!seat || (seat.occupantId !== null && seat.occupantId !== def.id)) {
            const free = seatRegistry.findNearestFreeSeat(anchorX, anchorZ, 12, {
              districtId: def.districtId,
              occupantId: def.id,
            });
            seat = free ? seatRegistry.claimSeat(free.id, def.id) : null;
            if (seat) {
              rec.seatAnchorId = seat.id;
              rec.seatHeight = seat.seatHeight;
              rec.sitTransitionTimer = 0.36;
            }
          }
          if (seat) {
            rec.behavior = 'sit';
            rec.seatHeight = seat.seatHeight;
            rec.x = rec.x + (seat.x - rec.x) * Math.min(1, simDt * 8.0);
            rec.y = seat.y;
            rec.z = rec.z + (seat.z - rec.z) * Math.min(1, simDt * 8.0);
            rec.yaw = smoothTurn(rec.yaw, seat.yaw, 8.0, simDt);
            if (rec.sitTransitionTimer > 0) {
              rec.sitTransitionTimer = Math.max(0, rec.sitTransitionTimer - simDt);
            }
          } else {
            // Fallback: stand idle if no unoccupied seat exists nearby (zero midair sitting)
            rec.seatAnchorId = null;
            rec.seatHeight = null;
            rec.behavior = 'idle';
            const baseYaw = sched?.rotationY ?? def.rotationY;
            rec.yaw = smoothTurn(rec.yaw, baseYaw, 3.5, simDt);
          }
        } else {
          if (rec.seatAnchorId) {
            seatRegistry.releaseSeat(def.id);
            rec.seatAnchorId = null;
            rec.seatHeight = null;
            rec.sitTransitionTimer = 0.3;
          }
          rec.moving = false;
          rec.behavior = schedBehavior;
          if (sched?.anchor) {
            rec.x = rec.x + (sched.anchor.x - rec.x) * Math.min(1, simDt * 1.2);
            rec.z = rec.z + (sched.anchor.z - rec.z) * Math.min(1, simDt * 1.2);
          }
          const baseYaw = sched?.rotationY ?? def.rotationY;
          const lookYaw =
            nextZone === 'active' && def.interactable && distToPlayer < 5.5
              ? Math.atan2(-dxp, -dzp)
              : baseYaw;
          rec.yaw = smoothTurn(rec.yaw, lookYaw, 3.5, simDt);
        }

        // Ambient chatter
        if (
          nextZone === 'active' &&
          !talkingNpcId &&
          distSq <= nearbySq &&
          def.ambientLines &&
          def.ambientLines.length > 0
        ) {
          rec.chatterCooldown -= simDt;
          if (rec.chatterCooldown <= 0 && this.chatterGlobalCooldown <= 0 && !liveWorld.ambientSubtitle) {
            const lineIdx = Math.floor(nowSec + i) % def.ambientLines.length;
            liveWorld.ambientSubtitle = {
              npcId: def.id,
              speaker: def.name,
              text: def.ambientLines[lineIdx],
              expiresAt: nowSec + 4.5,
            };
            rec.chatterCooldown = 22 + (i % 5) * 4;
            this.chatterGlobalCooldown = 9.0;
          }
        }
      }

      this.writeLive(rec);
    }

    liveWorld.npcStats.totalSpawned = this.records.length;
    liveWorld.npcStats.activeCount = activeCount;
    liveWorld.npcStats.midCount = midCount;
    liveWorld.npcStats.culledCount = culledCount;
    liveWorld.npcStats.nearbyCount = nearbyCount;
    liveWorld.npcStats.policePatrolCount = policePatrolCount;
    liveWorld.npcStats.nearestNpcId = nearestRec?.def.id ?? null;
    liveWorld.npcStats.nearestNpcName = nearestRec?.def.name ?? '—';
    liveWorld.npcStats.nearestNpcBehavior = nearestRec?.behavior ?? 'idle';

    liveWorld.combatStats.activeCombatNpcCount = activeCombatNpcCount;
    liveWorld.combatStats.hostileNpcCount = hostileNpcCount;
    liveWorld.combatStats.surrenderedNpcCount = surrenderedNpcCount;
    liveWorld.combatStats.coverNpcCount = coverNpcCount;
  }

  private writeLive(rec: NpcRuntimeRecord): void {
    const entry = liveWorld.npcs[rec.def.id];
    if (entry) {
      entry.x = rec.x;
      entry.y = rec.y;
      entry.z = rec.z;
      entry.yaw = rec.yaw;
      entry.moving = rec.moving;
      entry.behavior = rec.behavior;
      entry.zone = rec.zone;
      entry.visible = rec.visible;
      entry.alertTimer = rec.alertTimer;
      entry.health = rec.health;
      entry.maxHealth = rec.maxHealth;
      entry.hostile = rec.hostile;
      entry.surrendered = rec.surrendered;
      entry.faction = rec.faction;
      entry.weaponId = rec.weaponId;
      entry.inCover = rec.inCover;
      entry.seatAnchorId = rec.seatAnchorId;
      entry.seatHeight = rec.seatHeight;
      entry.knockdownTimer = rec.knockdownTimer;
      entry.recoverTimer = rec.recoverTimer;
    } else {
      liveWorld.npcs[rec.def.id] = {
        id: rec.def.id,
        x: rec.x,
        y: rec.y,
        z: rec.z,
        yaw: rec.yaw,
        moving: rec.moving,
        behavior: rec.behavior,
        zone: rec.zone,
        visible: rec.visible,
        alertTimer: rec.alertTimer,
        health: rec.health,
        maxHealth: rec.maxHealth,
        hostile: rec.hostile,
        surrendered: rec.surrendered,
        faction: rec.faction,
        weaponId: rec.weaponId,
        inCover: rec.inCover,
        seatAnchorId: rec.seatAnchorId,
        seatHeight: rec.seatHeight,
        knockdownTimer: rec.knockdownTimer,
        recoverTimer: rec.recoverTimer,
      };
    }
  }

  private syncStats(): void {
    liveWorld.npcStats.totalSpawned = this.records.length;
    liveWorld.npcStats.policePatrolCount = this.records.filter((r) => r.faction === 'police').length;
  }
}

export const npcSimEngine = new NpcSimulationEngine();
