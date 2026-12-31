import {family,visiting} from '../../world/transit';
import type { CameraMode, TimeOfDay } from '../../types/game';
import { soundEngine } from '../../systems/audio';
import { inputManager } from '../../systems/input';
import { liveWorld } from '../../systems/liveWorld';
import { chunkManager } from '../../world/chunkManager';
import { INTERIORS } from '../../data/interiors';
import {
  DEFAULT_SETTINGS,
  readSettingsFromStorage,
  sanitizeSettings,
  writeSettingsToStorage,
} from '../saveSchema';
import type { SliceCreator, WorldSlice } from './types';

function timeOfDayFromHour(hour: number): TimeOfDay {
  if (hour >= 17.5 && hour < 19.75) return 'dusk';
  if (hour >= 19.75 || hour < 5.5) return 'night';
  return 'day';
}

export const createWorldSlice: SliceCreator<WorldSlice> = (set, get) => {
  const existingSettings = typeof window !== 'undefined' ? readSettingsFromStorage() : null;

  return {
    phase: 'title',
    cameraMode: 'third-person',
    settings: existingSettings ?? { ...DEFAULT_SETTINGS },
    settingsOpen: false,
    mapOpen: false,
    physicsReady: false,
    physicsError: null,
    gameClock: {
      day: 1,
      hour: 10.5,
      timeScale: 1.0, // 1 game minute per real second (smooth open-world cycle)
      paused: false,
    },
    weather: 'clear',
    discoveredDistricts: ['main_chowk'],
    chunkStats: chunkManager.getStats(),
    activeInteriorId: null,
    activeRoomLabel: null,
    interiorTransitioning: false,
    returnExteriorPos: null,
    returnExteriorYaw: 0,

    setPhase: (phase) => {
      if (phase !== 'playing') {
        soundEngine.updateEngine(false, 0, false);
        inputManager.clearAll();
      }
      set({ phase });
    },

    togglePause: () => {
      const { phase, settingsOpen, mapOpen, journalOpen } = get();
      if (settingsOpen) {
        set({ settingsOpen: false });
        return;
      }
      if (journalOpen) {
        set({ journalOpen: false });
        inputManager.clearAll();
        return;
      }
      if (mapOpen) {
        set({ mapOpen: false });
        inputManager.clearAll();
        return;
      }
      if (phase === 'playing') {
        soundEngine.updateEngine(false, 0, false);
        inputManager.clearAll();
        if (typeof document !== 'undefined' && document.pointerLockElement) {
          document.exitPointerLock();
        }
        set({ phase: 'paused' });
      } else if (phase === 'paused') {
        inputManager.clearAll();
        set({ phase: 'playing' });
      }
    },

    toggleCameraMode: () => {
      const next: CameraMode = get().cameraMode === 'third-person' ? 'first-person' : 'third-person';
      soundEngine.playUiConfirm();
      set({ cameraMode: next });
      get().pushToast(next === 'first-person' ? 'First-person camera' : 'Third-person camera', 'info');
    },

    setCameraMode: (mode) => set({ cameraMode: mode }),

    updateSettings: (partial) => {
      const prevTod = get().settings.timeOfDay;
      const next = sanitizeSettings({ ...get().settings, ...partial });
      soundEngine.setSettings(next.muted, next.volume);
      writeSettingsToStorage(next);
      if (partial.timeOfDay && next.timeOfDay !== prevTod) {
        const mappedHour = next.timeOfDay === 'day' ? 10.5 : next.timeOfDay === 'dusk' ? 18.0 : 22.0;
        set((s) => ({
          settings: next,
          gameClock: { ...s.gameClock, hour: mappedHour },
        }));
      } else {
        set({ settings: next });
      }
      // Never call saveGame from the title screen: liveWorld/store still hold boot defaults until Continue/New Game
      if (get().phase !== 'title' && get().hasSave) {
        get().saveGame(true);
      }
    },

    cycleTimeOfDay: () => {
      const order: TimeOfDay[] = ['day', 'dusk', 'night'];
      const cur = get().settings.timeOfDay;
      const next = order[(order.indexOf(cur) + 1) % order.length];
      const mappedHour = next === 'day' ? 10.5 : next === 'dusk' ? 18.0 : 22.0;
      set((s) => ({ gameClock: { ...s.gameClock, hour: mappedHour } }));
      get().updateSettings({ timeOfDay: next });
      const label = next === 'day' ? 'Midday heat' : next === 'dusk' ? 'Golden hour' : 'Mirzapur night';
      get().pushToast(`Lighting: ${label}`, 'info');
    },

    setSettingsOpen: (open) => set({ settingsOpen: open }),

    setMapOpen: (open) => {
      if (open && get().phase !== 'playing' && get().phase !== 'paused') return;
      inputManager.clearAll();
      if (open) {
        soundEngine.updateEngine(false, 0, false);
        if (typeof document !== 'undefined' && document.pointerLockElement) {
          document.exitPointerLock();
        }
      }
      soundEngine.playUiConfirm();
      set({ mapOpen: open, ...(open ? { journalOpen: false, settingsOpen: false } : {}) });
    },

    toggleMap: () => {
      const st = get();
      if (!st.mapOpen && st.phase !== 'playing' && st.phase !== 'paused') return;
      st.setMapOpen(!st.mapOpen);
    },

    setPhysicsReady: (ready) => set({ physicsReady: ready, ...(ready ? { physicsError: null } : {}) }),
    setPhysicsError: (error) => set({ physicsError: error }),

    setGameClock: (partial) => {
      const prev = get().gameClock;
      const nextHour =
        typeof partial.hour === 'number' && Number.isFinite(partial.hour)
          ? ((partial.hour % 24) + 24) % 24
          : prev.hour;
      const nextDay =
        typeof partial.day === 'number' && Number.isFinite(partial.day)
          ? Math.max(1, Math.floor(partial.day))
          : prev.day;
      const nextClock = {
        ...prev,
        ...partial,
        day: nextDay,
        hour: nextHour,
      };
      const tod = timeOfDayFromHour(nextHour);
      set({
        gameClock: nextClock,
        settings: tod !== get().settings.timeOfDay ? { ...get().settings, timeOfDay: tod } : get().settings,
      });
    },

    advanceGameClock: (deltaHours) => {
      const { gameClock } = get();
      if (!Number.isFinite(deltaHours) || deltaHours === 0) return;
      const total = gameClock.hour + deltaHours;
      const dayShift = Math.floor(total / 24);
      const nextHour = ((total % 24) + 24) % 24;
      const nextDay = Math.max(1, gameClock.day + dayShift);
      const nextTod = timeOfDayFromHour(nextHour);
      set((s) => ({
        gameClock: { ...s.gameClock, day: nextDay, hour: nextHour },
        settings:
          nextTod !== s.settings.timeOfDay ? { ...s.settings, timeOfDay: nextTod } : s.settings,
      }));
    },

    setWeather: (weather) => set({ weather }),

    enterInterior: (interiorId, exitPos, exitYaw) => {
      if(interiorId==="courtyard_home"||interiorId==="indigo_home"){
        const {x,z}=exitPos;
        if(!visiting(x,z,get().gameClock.hour)){
          get().pushToast(family(x,z).surname+" family • No answer. Visit between 7 and 9 AM.","info");
          return;
        }
        get().pushToast(family(x,z).surname+" family • Please come in!","gold");
      }
      const def = INTERIORS[interiorId];
      if (!def || get().interiorTransitioning) return;
      inputManager.clearAll();
      soundEngine.playUiConfirm();
      soundEngine.updateEngine(false, 0, false);
      set({
        interiorTransitioning: true,
        interactionTarget: null,
        inVehicle: false,
        activeVehicleId: null,
      });
      liveWorld.inVehicle = false;
      const applyEnter = () => {
        liveWorld.playerPos.x = def.spawnPos.x;
        liveWorld.playerPos.y = def.spawnPos.y;
        liveWorld.playerPos.z = def.spawnPos.z;
        liveWorld.playerYaw = def.spawnYaw;
        liveWorld.cameraYaw = def.spawnYaw;
        liveWorld.pendingPlayerTeleport = { pos: { ...def.spawnPos }, yaw: def.spawnYaw };
        set({
          activeInteriorId: interiorId,
          activeRoomLabel: def.rooms[0]?.label ?? def.name,
          returnExteriorPos: { ...exitPos },
          returnExteriorYaw: exitYaw,
          interiorTransitioning: false,
        });
        get().pushToast(`Entered ${def.name}`, 'info');
      };
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        window.setTimeout(applyEnter, 180);
      } else {
        applyEnter();
      }
    },

    exitInterior: () => {
      const st = get();
      if (!st.activeInteriorId || st.interiorTransitioning) return;
      const targetPos = st.returnExteriorPos ?? { x: -4.5, y: 0, z: 12.2 };
      const targetYaw = st.returnExteriorYaw ?? 0;
      inputManager.clearAll();
      soundEngine.playUiConfirm();
      set({ interiorTransitioning: true, interactionTarget: null });
      const applyExit = () => {
        liveWorld.playerPos.x = targetPos.x;
        liveWorld.playerPos.y = targetPos.y;
        liveWorld.playerPos.z = targetPos.z;
        liveWorld.playerYaw = targetYaw;
        liveWorld.cameraYaw = targetYaw;
        liveWorld.pendingPlayerTeleport = { pos: { ...targetPos }, yaw: targetYaw };
        set({
          activeInteriorId: null,
          activeRoomLabel: null,
          returnExteriorPos: null,
          interiorTransitioning: false,
        });
      };
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        window.setTimeout(applyExit, 180);
      } else {
        applyExit();
      }
    },

    setActiveRoomLabel: (label) => {
      if (get().activeRoomLabel !== label) set({ activeRoomLabel: label });
    },

    updateChunkStats: (stats) => {
      set((s) => {
        const discovered = s.discoveredDistricts.includes(stats.districtId)
          ? s.discoveredDistricts
          : [...s.discoveredDistricts, stats.districtId];
        return {
          chunkStats: stats,
          discoveredDistricts: discovered,
        };
      });
    },

    returnToTitle: () => {
      soundEngine.updateEngine(false, 0, false);
      inputManager.clearAll();
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock();
      }
      liveWorld.talkingNpcId = null;
      set({
        phase: 'title',
        settingsOpen: false,
        mapOpen: false,
        journalOpen: false,
        activeInteriorId: null,
        activeRoomLabel: null,
        interiorTransitioning: false,
        returnExteriorPos: null,
        activeDialogueId: null,
        activeDialogueNodeId: null,
      });
    },
  };
};
