import { LANDMARK_LOCATIONS, isPointInsideBuilding } from '../../data/worldLayout';
import { getFastTravelPointById } from '../../data/fastTravel';
import { isPointInWater } from '../../world/roadNetwork';
import { soundEngine } from '../../systems/audio';
import { isDevToolsEnabled } from '../../systems/devMode';
import { liveWorld, resetLiveWorldPositions } from '../../systems/liveWorld';
import { crimeSystem } from '../../systems/crimeSystem';
import { policePursuitEngine } from '../../systems/policePursuit';
import { WORLD_CONFIG } from '../../world/worldConfig';
import { chunkManager } from '../../world/chunkManager';
import type { PlayerSlice, SliceCreator } from './types';

let toastSeq = 1;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const createPlayerSlice: SliceCreator<PlayerSlice> = (set, get) => ({
  inVehicle: false,
  activeVehicleId: null,
  health: 100,
  maxHealth: 100,
  money: 1200,
  wantedLevel: 0,
  inventory: {},
  relationships: {},
  activeCharacterId: 'guddu',
  unlockedCharacters: ['guddu', 'bablu'],
  devToolsOpen: false,
  physicsDebug: false,
  toasts: [],

  setInVehicle: (inVehicle, vehicleId = 'hero_motorcycle') => {
    liveWorld.inVehicle = inVehicle;
    set({
      inVehicle,
      activeVehicleId: inVehicle ? (vehicleId ?? 'hero_motorcycle') : null,
    });
    soundEngine.playBikeMount(inVehicle);
    if (inVehicle && get().missionStepId === 'mount_bike') {
      get().advanceMissionStep('deliver_haveli');
    }
  },

  damagePlayer: (amount) => {
    const st=get();
    if(st.phase==='dead'||!Number.isFinite(amount)||amount<=0)return;
    const health=Math.max(0,st.health-amount);
    if(health>0){set({health});return;}
    liveWorld.inVehicle=false;
    liveWorld.activeVehicleId=null;
    soundEngine.updateEngine(false,0,false);
    set({health:0,phase:'dead',inVehicle:false,activeVehicleId:null,interactionTarget:null});
  },

  respawnAtHospital:()=>{
    const st=get();
    if(st.phase!=='dead')return;
    crimeSystem.clearWanted();
    policePursuitEngine.reset();
    liveWorld.playerKnockdownTimer=liveWorld.playerStumbleTimer=liveWorld.playerRecoverTimer=0;
    liveWorld.playerKnockback.x=liveWorld.playerKnockback.z=0;
    set({health:st.maxHealth,wantedLevel:0});
    if(!get().fastTravelTo('ft_venue_2')){set({health:0});return;}
    set({phase:'playing'});
    get().saveGame(true);
  },

  handlePlayerArrest: (fine) => {
    const st = get();
    const thanaDrop = {
      x: LANDMARK_LOCATIONS.policeStation.x,
      y: 0,
      z: LANDMARK_LOCATIONS.policeStation.z - 12,
    };
    crimeSystem.clearWanted();
    policePursuitEngine.reset();
    liveWorld.inVehicle = false;
    liveWorld.activeVehicleId = null;
    liveWorld.playerPos.x = thanaDrop.x;
    liveWorld.playerPos.y = 0;
    liveWorld.playerPos.z = thanaDrop.z;
    liveWorld.playerYaw = Math.PI;
    liveWorld.cameraYaw = Math.PI;
    liveWorld.pendingPlayerTeleport = { pos: thanaDrop, yaw: Math.PI };
    set({
      inVehicle: false,
      activeVehicleId: null,
      wantedLevel: 0,
      health: 100,
      money: Math.max(0, st.money - Math.max(0, Math.round(fine))),
    });
    st.pushToast(`Arrested — fined ₹${Math.round(fine)}, released at Kotwali Thana.`, 'danger');
    st.saveGame(true);
  },

  adjustRelationship: (npcId, delta) => {
    set((s) => {
      const nextVal = clamp((s.relationships[npcId] ?? 0) + delta, -100, 100);
      return {
        relationships: { ...s.relationships, [npcId]: nextVal },
      };
    });
  },

  toggleDevTools: () => {
    if (!isDevToolsEnabled()) return;
    set((s) => ({ devToolsOpen: !s.devToolsOpen }));
  },

  setPhysicsDebug: (enabled) => {
    if (!isDevToolsEnabled()) return;
    set({ physicsDebug: enabled });
  },

  teleportPlayer: (pos, yaw) => {
    if (!isDevToolsEnabled()) return false;
    if (isPointInsideBuilding(pos.x, pos.z, 0.35)) {
      console.warn('[MIRZAPUR] Blocked dev teleport inside building collider:', pos);
      return false;
    }
    const r = WORLD_CONFIG.playableHalf - 2;
    if(Math.hypot(pos.x,pos.z)>r) return false;
    const safe = {
      x: clamp(pos.x, -r, r),
      y: clamp(pos.y, 0, 5),
      z: clamp(pos.z, -r, r),
    };
    if (get().inVehicle) {
      resetLiveWorldPositions(safe, yaw, safe, yaw);
    } else {
      liveWorld.playerPos.x = safe.x;
      liveWorld.playerPos.y = safe.y;
      liveWorld.playerPos.z = safe.z;
      liveWorld.playerYaw = yaw;
      liveWorld.cameraYaw = yaw;
      liveWorld.pendingPlayerTeleport = { pos: { ...safe }, yaw };
    }
    const chunkRes = chunkManager.update(safe.x, safe.z);
    get().updateChunkStats(chunkRes.stats);
    get().pushToast(`Teleported to (${safe.x.toFixed(1)}, ${safe.z.toFixed(1)})`, 'info');
    return true;
  },

  fastTravelTo: (pointId) => {
    const point = getFastTravelPointById(pointId);
    if (!point) return false;
    if (isPointInsideBuilding(point.pos.x, point.pos.z, 0.3) || isPointInWater(point.pos.x, point.pos.z, 0.5)) {
      get().pushToast('Fast travel destination blocked.', 'danger');
      return false;
    }

    const r = WORLD_CONFIG.playableHalf - 2;
    const safe = {
      x: clamp(point.pos.x, -r, r),
      y: clamp(point.pos.y, 0, 5),
      z: clamp(point.pos.z, -r, r),
    };
    const st = get();

    if (st.activeInteriorId) {
      set({
        activeInteriorId: null,
        activeRoomLabel: null,
        returnExteriorPos: null,
        interiorTransitioning: false,
      });
    }

    if (st.inVehicle && !st.activeInteriorId) {
      const vid = st.activeVehicleId ?? 'hero_motorcycle';
      if (liveWorld.vehicles[vid]) {
        liveWorld.vehicles[vid].x = safe.x;
        liveWorld.vehicles[vid].y = safe.y;
        liveWorld.vehicles[vid].z = safe.z;
        liveWorld.vehicles[vid].yaw = point.yaw;
      }
      resetLiveWorldPositions(safe, point.yaw, safe, point.yaw);
    } else {
      liveWorld.playerPos.x = safe.x;
      liveWorld.playerPos.y = safe.y;
      liveWorld.playerPos.z = safe.z;
      liveWorld.playerYaw = point.yaw;
      liveWorld.cameraYaw = point.yaw;
      liveWorld.pendingPlayerTeleport = { pos: { ...safe }, yaw: point.yaw };
    }

    const chunkRes = chunkManager.update(safe.x, safe.z);
    set((s) => ({
      mapOpen: false,
      phase: s.phase === 'paused' ? 'playing' : s.phase,
      chunkStats: chunkRes.stats,
      discoveredDistricts: s.discoveredDistricts.includes(point.districtId)
        ? s.discoveredDistricts
        : [...s.discoveredDistricts, point.districtId],
    }));

    soundEngine.playUiConfirm();
    st.pushToast(
      st.wantedLevel > 0
        ? `Fast traveled to ${point.label} — police still alert!`
        : `Arrived at ${point.label}`,
      st.wantedLevel > 0 ? 'gold' : 'success',
    );
    st.saveGame(true);
    return true;
  },

  pushToast: (text, tone = 'info') => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 3400);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
});
