import type {
  ActivityId,
  CampaignEndingId,
  CharacterId,
  DistrictId,
  GameSettings,
  MissionId,
  SaveData,
  SaveDataV1,
  TimeOfDay,
  Vec3,
  VehicleCategory,
  VehicleSaveState,
  WeaponId,
  WeaponLoadoutSaveState,
  CrimeSaveState,
  GangFaction,
  WeatherType,
} from '../types/game';
import { OPEN_WORLD_ACTIVITIES } from '../data/activities';
import { CAMPAIGN_ENDINGS, DEFAULT_UNLOCKED_ACTIVITIES } from '../systems/missionEngine';
import {
  INITIAL_BIKE_SPAWN,
  INITIAL_PLAYER_SPAWN,
  WORLD_BOUNDS,
  isPointInsideBuilding,
} from '../data/worldLayout';
import {
  INITIAL_FLEET_VEHICLES,
  VEHICLE_CATEGORIES,
  VEHICLE_SPECS,
} from '../data/vehicles';
import { WEAPON_ORDER, hydrateWeaponLoadout } from '../data/weapons';
import { CHARACTER_PROFILES } from '../data/characters';
import {
  LEGACY_MISSION_ID_MAP,
  MISSIONS,
  PRIMARY_MISSION_ID,
  resolveMissionId,
} from '../data/missions';
import { isPointInWater } from '../world/roadNetwork';
import { DISTRICTS, getDistrictAt } from '../world/worldConfig';

const slotPrefix=typeof window!=='undefined' && new URLSearchParams(window.location?.search).get('dev')==='1'?'qa_':'';
export const SAVE_V2_KEY = slotPrefix+'mirzapur_open_world_save_v2';
export const LEGACY_SAVE_V1_KEY = slotPrefix+'mirzapur_s1_save_v1';
export const SETTINGS_KEY = slotPrefix+'mirzapur_s1_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  muted: false,
  volume: 0.65,
  vehicleVolume: .8,
  timeOfDay: 'day',
  cameraSensitivity: 1.0,
  graphicsQuality: 'auto',
  invertY: false,
  showPerfMonitor: false,
};

const VALID_TIME_OF_DAY: TimeOfDay[] = ['day', 'dusk', 'night'];
const VALID_GRAPHICS: GameSettings['graphicsQuality'][] = ['auto', 'performance', 'high'];
const VALID_WEATHER: WeatherType[] = ['clear', 'haze', 'dust', 'fog', 'rain', 'monsoon'];
const VALID_CHARACTERS = Object.keys(CHARACTER_PROFILES) as CharacterId[];
const VALID_DISTRICTS = DISTRICTS.map((d) => d.id);
const VALID_ACTIVITIES = OPEN_WORLD_ACTIVITIES.map((a) => a.id);
const VALID_ENDINGS = Object.keys(CAMPAIGN_ENDINGS) as CampaignEndingId[];

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const s = raw as Record<string, unknown>;
  return {
    muted: typeof s.muted === 'boolean' ? s.muted : DEFAULT_SETTINGS.muted,
    vehicleVolume: isFiniteNumber(s.vehicleVolume)?clamp(s.vehicleVolume,0,1):.8,
    volume: isFiniteNumber(s.volume) ? clamp(s.volume, 0, 1) : DEFAULT_SETTINGS.volume,
    timeOfDay: VALID_TIME_OF_DAY.includes(s.timeOfDay as TimeOfDay)
      ? (s.timeOfDay as TimeOfDay)
      : DEFAULT_SETTINGS.timeOfDay,
    cameraSensitivity: isFiniteNumber(s.cameraSensitivity)
      ? clamp(s.cameraSensitivity, 0.4, 2.0)
      : DEFAULT_SETTINGS.cameraSensitivity,
    graphicsQuality: VALID_GRAPHICS.includes(s.graphicsQuality as GameSettings['graphicsQuality'])
      ? (s.graphicsQuality as GameSettings['graphicsQuality'])
      : DEFAULT_SETTINGS.graphicsQuality,
    invertY: typeof s.invertY === 'boolean' ? s.invertY : DEFAULT_SETTINGS.invertY,
    showPerfMonitor:
      typeof s.showPerfMonitor === 'boolean'
        ? s.showPerfMonitor
        : DEFAULT_SETTINGS.showPerfMonitor,
  };
}

function sanitizeVec3(raw: unknown, fallback: Vec3): Vec3 {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const v = raw as Record<string, unknown>;
  const r = WORLD_BOUNDS.playableRadius - 2;
  const x = isFiniteNumber(v.x) ? clamp(v.x, -r, r) : fallback.x;
  const z = isFiniteNumber(v.z) ? clamp(v.z, -r, r) : fallback.z;
  const y = isFiniteNumber(v.y) ? clamp(v.y, 0, 5) : fallback.y;
  if (Math.hypot(x,z)>r) return { ...fallback };
  if (isPointInsideBuilding(x, z, 0.25)) {
    return { ...fallback };
  }
  return { x, y, z };
}

function sanitizeStringRecord(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'string') {
        out[k] = v;
      }
    }
  }
  return out;
}

function sanitizeBooleanRecord(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'boolean') {
        out[k] = v;
      }
    }
  }
  return out;
}

function sanitizeNumberRecord(raw: unknown, min: number, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof k === 'string' && isFiniteNumber(v)) {
        out[k] = clamp(v, min, max);
      }
    }
  }
  return out;
}

export function hourFromTimeOfDay(tod: TimeOfDay): number {
  if (tod === 'dusk') return 18.0;
  if (tod === 'night') return 22.0;
  return 10.5;
}

/**
 * Automatically migrates a legacy v1 save into Save v2 format.
 */
export function migrateV1ToV2(v1: SaveDataV1): SaveData {
  const settings = sanitizeSettings(v1.settings);
  const playerPos = sanitizeVec3(v1.playerPos, INITIAL_PLAYER_SPAWN.pos);
  const bikePos = sanitizeVec3(v1.bikePos, INITIAL_BIKE_SPAWN.pos);
  const bikeYaw = isFiniteNumber(v1.bikeYaw) ? v1.bikeYaw : INITIAL_BIKE_SPAWN.yaw;

  const activeMissionId = resolveMissionId(v1.activeMissionId);
  const missionDef = MISSIONS[activeMissionId];
  const validSteps = missionDef.steps.map((s) => s.id);
  const activeStepId = validSteps.includes(v1.missionStepId)
    ? v1.missionStepId
    : missionDef.steps[0].id;

  const completed: MissionId[] = [];
  if (Array.isArray(v1.completedMissions)) {
    for (const rawId of v1.completedMissions) {
      const mapped = LEGACY_MISSION_ID_MAP[rawId] ?? rawId;
      if (MISSIONS[mapped] && !completed.includes(mapped)) {
        completed.push(mapped);
      }
    }
  }

  const unlockedRaw = Array.isArray(v1.unlockedCharacters) ? v1.unlockedCharacters : [];
  const unlockedCharacters = unlockedRaw.filter((id): id is CharacterId =>
    VALID_CHARACTERS.includes(id as CharacterId),
  );
  if (!unlockedCharacters.includes('guddu')) unlockedCharacters.unshift('guddu');
  if (!unlockedCharacters.includes('bablu')) unlockedCharacters.push('bablu');

  const activeCharacterId: CharacterId = VALID_CHARACTERS.includes(v1.activeCharacterId)
    ? v1.activeCharacterId
    : 'guddu';

  const currentDistrict = getDistrictAt(playerPos.x, playerPos.z);
  const discoveredDistricts: DistrictId[] =
    currentDistrict === 'main_chowk' ? ['main_chowk'] : ['main_chowk', currentDistrict];

  const migratedChoices = sanitizeStringRecord(v1.choices);
  if (migratedChoices.ep1_outcome && !migratedChoices.crossroads_outcome) {
    migratedChoices.crossroads_outcome = migratedChoices.ep1_outcome;
    delete migratedChoices.ep1_outcome;
  }

  return {
    version: 2,
    savedAt: isFiniteNumber(v1.savedAt) && v1.savedAt > 0 ? v1.savedAt : Date.now(),
    playerPos,
    playerYaw: isFiniteNumber(v1.playerYaw) ? v1.playerYaw : INITIAL_PLAYER_SPAWN.yaw,
    activeCharacterId,
    unlockedCharacters,
    activeVehicleId: v1.inVehicle === true ? 'hero_motorcycle' : null,
    vehicles: {
      hero_motorcycle: {
        pos: bikePos,
        yaw: bikeYaw,
        health: 100,
        fuel: 100,
      },
    },
    health: isFiniteNumber(v1.health) ? clamp(v1.health, 1, 100) : 100,
    money: isFiniteNumber(v1.money) ? clamp(Math.round(v1.money), 0, 99999999) : 1200,
    wantedLevel: isFiniteNumber(v1.wantedLevel) ? clamp(Math.round(v1.wantedLevel), 0, 5) : 0,
    inventory: {},
    relationships: {},
    missions: {
      activeMissionId,
      activeStepId,
      completed,
      failed: [],
      choices: migratedChoices,
      storyFlags: {},
      unlockedActivities: [...DEFAULT_UNLOCKED_ACTIVITIES],
      stepProgress: 0,
      stepTimerSec: 0,
      endingId: null,
      rewardsEarned: 0,
    },
    world: {
      gameDay: 1,
      gameHour: hourFromTimeOfDay(settings.timeOfDay),
      weather: 'clear',
      discoveredDistricts,
    },
    settings,
  };
}

/**
 * Validates and sanitizes a Save v2 payload, or migrates a Save v1 payload if detected.
 */
export function sanitizeSaveData(raw: unknown): { data: SaveData; migratedFromV1: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;

  if (p.version === 1) {
    if (!isFiniteNumber(p.savedAt) || p.savedAt <= 0) return null;
    if (!p.playerPos || typeof p.playerPos !== 'object') return null;
    if (!p.bikePos || typeof p.bikePos !== 'object') return null;
    return {
      data: migrateV1ToV2(p as unknown as SaveDataV1),
      migratedFromV1: true,
    };
  }

  if (p.version !== 2) return null;
  if (!isFiniteNumber(p.savedAt) || p.savedAt <= 0) return null;
  if (!p.playerPos || typeof p.playerPos !== 'object') return null;

  const settings = sanitizeSettings(p.settings);
  const playerPos = sanitizeVec3(p.playerPos, INITIAL_PLAYER_SPAWN.pos);

  const vehicles: Record<string, VehicleSaveState> = {};
  const placed: Array<{ x: number; z: number }> = [];
  const fleetById = new Map(INITIAL_FLEET_VEHICLES.map((v) => [v.id, v]));

  const resolveNonOverlappingPos = (rawPos: Vec3, fallback: Vec3): Vec3 => {
    const candidate = sanitizeVec3(rawPos, fallback);
    const isClear = (x: number, z: number) => {
      if (isPointInsideBuilding(x, z, 0.45) || isPointInWater(x, z, 0.5)) return false;
      for (const prev of placed) {
        if (Math.hypot(prev.x - x, prev.z - z) < 2.6) return false;
      }
      return true;
    };
    if (isClear(candidate.x, candidate.z)) return candidate;
    // Spiral search outward to keep vehicles cleanly separated
    const rLimit = WORLD_BOUNDS.playableRadius - 4;
    for (let ring = 1; ring <= 8; ring++) {
      const dist = ring * 2.8;
      for (let step = 0; step < 8; step++) {
        const ang = (step * Math.PI) / 4;
        const tx = clamp(candidate.x + Math.cos(ang) * dist, -rLimit, rLimit);
        const tz = clamp(candidate.z + Math.sin(ang) * dist, -rLimit, rLimit);
        if (Math.hypot(tx,tz)<=rLimit && isClear(tx, tz)) return { x: tx, y: 0, z: tz };
      }
    }
    return { ...fallback };
  };

  if (p.vehicles && typeof p.vehicles === 'object' && !Array.isArray(p.vehicles)) {
    for (const [vid, vRaw] of Object.entries(p.vehicles as Record<string, unknown>)) {
      if (!vRaw || typeof vRaw !== 'object') continue;
      const vo = vRaw as Record<string, unknown>;
      const def = fleetById.get(vid);
      const fallbackPos = def?.position ?? (vid === 'hero_motorcycle' ? INITIAL_BIKE_SPAWN.pos : INITIAL_PLAYER_SPAWN.pos);
      const category = VEHICLE_CATEGORIES.includes(vo.category as VehicleCategory)
        ? (vo.category as VehicleCategory)
        : def?.category;
      const maxHp = category ? VEHICLE_SPECS[category].maxHealth : 300;
      const rawColor = typeof vo.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(vo.color) ? vo.color : undefined;
      const rawLabel = typeof vo.label === 'string' && vo.label.trim().length > 0 ? vo.label.trim().slice(0, 48) : undefined;
      const safePos = resolveNonOverlappingPos(
        (vo.pos && typeof vo.pos === 'object' ? (vo.pos as Vec3) : fallbackPos),
        fallbackPos,
      );
      if (category === 'sedan' && Math.abs(safePos.x)<12 && Math.abs(safePos.z)<6 &&
          !(p.inVehicle && p.activeVehicleId===vid)) {
        // Preserve ownership, but reopen the thoroughfare on load.
        const bay=resolveNonOverlappingPos(def?.position ?? {x:-32,y:0,z:8},fallbackPos);
        Object.assign(safePos,bay);
      }
      placed.push({ x: safePos.x, z: safePos.z });
      vehicles[vid] = {
        pos: safePos,
        yaw: isFiniteNumber(vo.yaw) ? vo.yaw : (def?.yaw ?? INITIAL_BIKE_SPAWN.yaw),
        health: isFiniteNumber(vo.health) ? clamp(vo.health, 0, maxHp) : Math.min(100, maxHp),
        fuel: isFiniteNumber(vo.fuel) ? clamp(vo.fuel, 0, 100) : 100,
        ...(category ? { category } : {}),
        ...(rawColor ? { color: rawColor } : {}),
        ...(rawLabel ? { label: rawLabel } : {}),
      };
    }
  }
  if (!vehicles.hero_motorcycle) {
    vehicles.hero_motorcycle = {
      pos: { ...INITIAL_BIKE_SPAWN.pos },
      yaw: INITIAL_BIKE_SPAWN.yaw,
      health: VEHICLE_SPECS.motorcycle.maxHealth,
      fuel: 100,
      category: 'motorcycle',
      color: '#8f241f',
      label: 'Hero Cruiser',
    };
  }

  const activeVehicleId =
    typeof p.activeVehicleId === 'string' && vehicles[p.activeVehicleId]
      ? p.activeVehicleId
      : null;

  const mRaw = (p.missions && typeof p.missions === 'object' ? p.missions : {}) as Record<string, unknown>;
  const activeMissionId = resolveMissionId(
    typeof mRaw.activeMissionId === 'string' ? mRaw.activeMissionId : PRIMARY_MISSION_ID,
  );
  const missionDef = MISSIONS[activeMissionId];
  const savedPoint=mRaw.checkpoint as {pos?:Vec3;yaw?:number}|undefined;
  const checkpoint=savedPoint?.pos && isFiniteNumber(savedPoint.yaw)
    ? {pos:sanitizeVec3(savedPoint.pos,playerPos),yaw:savedPoint.yaw} : undefined;
  const validSteps = missionDef.steps.map((s) => s.id);
  const activeStepId =
    typeof mRaw.activeStepId === 'string' && validSteps.includes(mRaw.activeStepId)
      ? mRaw.activeStepId
      : missionDef.steps[0].id;

  const completed: MissionId[] = [];
  if (Array.isArray(mRaw.completed)) {
    for (const rawId of mRaw.completed) {
      if (typeof rawId !== 'string') continue;
      const mapped = LEGACY_MISSION_ID_MAP[rawId] ?? rawId;
      if (MISSIONS[mapped] && !completed.includes(mapped)) completed.push(mapped);
    }
  }

  const failed: MissionId[] = [];
  if (Array.isArray(mRaw.failed)) {
    for (const rawId of mRaw.failed) {
      if (typeof rawId === 'string' && MISSIONS[rawId] && !failed.includes(rawId)) {
        failed.push(rawId);
      }
    }
  }

  const unlockedRaw = Array.isArray(p.unlockedCharacters) ? p.unlockedCharacters : [];
  const unlockedCharacters = unlockedRaw.filter((id): id is CharacterId =>
    VALID_CHARACTERS.includes(id as CharacterId),
  );
  if (!unlockedCharacters.includes('guddu')) unlockedCharacters.unshift('guddu');
  if (!unlockedCharacters.includes('bablu')) unlockedCharacters.push('bablu');

  const activeCharacterId: CharacterId = VALID_CHARACTERS.includes(p.activeCharacterId as CharacterId)
    ? (p.activeCharacterId as CharacterId)
    : 'guddu';

  const wRaw = (p.world && typeof p.world === 'object' ? p.world : {}) as Record<string, unknown>;
  const discoveredRaw = Array.isArray(wRaw.discoveredDistricts) ? wRaw.discoveredDistricts : [];
  const discoveredDistricts = discoveredRaw.filter((id): id is DistrictId =>
    VALID_DISTRICTS.includes(id as DistrictId),
  );
  if (!discoveredDistricts.includes('main_chowk')) discoveredDistricts.unshift('main_chowk');

  const weather: WeatherType = VALID_WEATHER.includes(wRaw.weather as WeatherType)
    ? (wRaw.weather as WeatherType)
    : 'clear';

  // Optional Milestone 4 weapon loadout sanitization
  let weapons: WeaponLoadoutSaveState | undefined;
  if (p.weapons && typeof p.weapons === 'object') {
    const wRaw = p.weapons as Record<string, unknown>;
    const hydrated = hydrateWeaponLoadout({
      equippedId: WEAPON_ORDER.includes(wRaw.equippedId as WeaponId)
        ? (wRaw.equippedId as WeaponId)
        : 'fists',
      slots: (wRaw.slots && typeof wRaw.slots === 'object' ? wRaw.slots : {}) as WeaponLoadoutSaveState['slots'],
    });
    weapons = hydrated;
  }

  // Optional Milestone 4 crime/reputation sanitization
  let crime: CrimeSaveState | undefined;
  if (p.crime && typeof p.crime === 'object') {
    const cRaw = p.crime as Record<string, unknown>;
    const districtHostility: Partial<Record<DistrictId, number>> = {};
    if (cRaw.districtHostility && typeof cRaw.districtHostility === 'object') {
      for (const [k, v] of Object.entries(cRaw.districtHostility as Record<string, unknown>)) {
        if (VALID_DISTRICTS.includes(k as DistrictId) && isFiniteNumber(v)) {
          districtHostility[k as DistrictId] = clamp(v, 0, 100);
        }
      }
    }
    const validFactions: GangFaction[] = ['tripathi', 'shukla', 'local_bazaar', 'police', 'civilian'];
    const gangReputation: Partial<Record<GangFaction, number>> = {};
    if (cRaw.gangReputation && typeof cRaw.gangReputation === 'object') {
      for (const [k, v] of Object.entries(cRaw.gangReputation as Record<string, unknown>)) {
        if (validFactions.includes(k as GangFaction) && isFiniteNumber(v)) {
          gangReputation[k as GangFaction] = clamp(v, -100, 100);
        }
      }
    }
    crime = {
      suspicion: isFiniteNumber(cRaw.suspicion) ? clamp(cRaw.suspicion, 0, 100) : 0,
      wantedHeat: isFiniteNumber(cRaw.wantedHeat) ? clamp(cRaw.wantedHeat, 0, 500) : 0,
      districtHostility,
      gangReputation,
      totalCrimes: isFiniteNumber(cRaw.totalCrimes) ? Math.max(0, Math.floor(cRaw.totalCrimes)) : 0,
      arrests: isFiniteNumber(cRaw.arrests) ? Math.max(0, Math.floor(cRaw.arrests)) : 0,
      escapes: isFiniteNumber(cRaw.escapes) ? Math.max(0, Math.floor(cRaw.escapes)) : 0,
    };
  }

  return {
    data: {
      version: 2,
      savedAt: p.savedAt,
      playerPos,
      playerYaw: isFiniteNumber(p.playerYaw) ? p.playerYaw : INITIAL_PLAYER_SPAWN.yaw,
      activeCharacterId,
      unlockedCharacters,
      activeVehicleId,
      vehicles,
      health: isFiniteNumber(p.health) ? clamp(p.health, 1, 100) : 100,
      money: isFiniteNumber(p.money) ? clamp(Math.round(p.money), 0, 99999999) : 1200,
      wantedLevel: isFiniteNumber(p.wantedLevel) ? clamp(Math.round(p.wantedLevel), 0, 5) : 0,
      inventory: sanitizeNumberRecord(p.inventory, 0, 9999),
      relationships: sanitizeNumberRecord(p.relationships, -100, 100),
      missions: {
        checkpoint,
        activeMissionId,
        activeStepId,
        completed,
        failed,
        choices: sanitizeStringRecord(mRaw.choices),
        storyFlags: sanitizeBooleanRecord(mRaw.storyFlags),
        unlockedActivities: Array.isArray(mRaw.unlockedActivities)
          ? Array.from(
              new Set([
                ...DEFAULT_UNLOCKED_ACTIVITIES,
                ...mRaw.unlockedActivities.filter((a): a is ActivityId =>
                  VALID_ACTIVITIES.includes(a as ActivityId),
                ),
              ]),
            )
          : [...DEFAULT_UNLOCKED_ACTIVITIES],
        stepProgress: isFiniteNumber(mRaw.stepProgress) ? clamp(mRaw.stepProgress, 0, 10000) : 0,
        stepTimerSec: isFiniteNumber(mRaw.stepTimerSec) ? clamp(mRaw.stepTimerSec, 0, 3600) : 0,
        endingId: VALID_ENDINGS.includes(mRaw.endingId as CampaignEndingId)
          ? (mRaw.endingId as CampaignEndingId)
          : null,
        rewardsEarned: isFiniteNumber(mRaw.rewardsEarned)
          ? clamp(Math.round(mRaw.rewardsEarned), 0, 99999999)
          : 0,
      },
      world: {
        gameDay: isFiniteNumber(wRaw.gameDay) ? Math.max(1, Math.floor(wRaw.gameDay)) : 1,
        gameHour: isFiniteNumber(wRaw.gameHour)
          ? ((wRaw.gameHour % 24) + 24) % 24
          : hourFromTimeOfDay(settings.timeOfDay),
        weather,
        discoveredDistricts,
      },
      ...(weapons ? { weapons } : {}),
      ...(crime ? { crime } : {}),
      settings,
    },
    migratedFromV1: false,
  };
}

export const BACKUP_KEY=SAVE_V2_KEY+'_previous';

function validated(raw: string | null) {
  if(!raw)return null;
  try { return sanitizeSaveData(JSON.parse(raw)); }
  catch { return null; }
}

export function readSaveFromStorage(){
  try {
    for(const key of [SAVE_V2_KEY,BACKUP_KEY,LEGACY_SAVE_V1_KEY]){
      const result=validated(window.localStorage.getItem(key));
      if(result)return {...result,recovered:key===BACKUP_KEY};
    }
  } catch { console.warn('Browser save storage unavailable'); }
  return null;
}

export function writeSaveToStorage(data: SaveData): boolean {
  try {
    const storage=window.localStorage;
    const serialized=JSON.stringify(data);
    const previous=storage.getItem(SAVE_V2_KEY);
    // Never promote corrupt data. A failed setItem leaves the old slot intact.
    if(previous && validated(previous))storage.setItem(BACKUP_KEY,previous);
    storage.setItem(SAVE_V2_KEY,serialized);
    return true;
  } catch {
    console.warn('Could not write game save');
    return false;
  }
}

export function readSettingsFromStorage(): GameSettings | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    return sanitizeSettings(JSON.parse(raw));
  } catch (err) {
    console.warn('[MIRZAPUR] Failed to parse settings from localStorage:', err);
    return null;
  }
}

export function writeSettingsToStorage(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('[MIRZAPUR] Could not persist settings to localStorage:', err);
  }
}
