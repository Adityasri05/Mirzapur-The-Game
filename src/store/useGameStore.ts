import {boardingCheckpoint} from '../world/transit';
import { create } from 'zustand';
import type { SaveData, VehicleSaveState } from '../types/game';
import { INITIAL_BIKE_SPAWN, INITIAL_PLAYER_SPAWN } from '../data/worldLayout';
import { VEHICLE_SPECS, createInitialFleetMap } from '../data/vehicles';
import { MISSIONS, PRIMARY_MISSION_ID } from '../data/missions';
import { liveWorld, resetLiveWorldPositions } from '../systems/liveWorld';
import { soundEngine } from '../systems/audio';
import { inputManager } from '../systems/input';
import { npcSimEngine } from '../systems/npcAi';
import { trafficEngine } from '../systems/trafficAi';
import { combatSystem } from '../systems/combatSystem';
import { crimeSystem } from '../systems/crimeSystem';
import { policePursuitEngine } from '../systems/policePursuit';
import { DEFAULT_UNLOCKED_ACTIVITIES } from '../systems/missionEngine';
import { chunkManager } from '../world/chunkManager';
import {
  hourFromTimeOfDay,
  readSaveFromStorage,
  readSettingsFromStorage,
  writeSaveToStorage,
  writeSettingsToStorage,
} from './saveSchema';
import { createWorldSlice } from './slices/worldSlice';
import { createMissionSlice } from './slices/missionSlice';
import { createPlayerSlice } from './slices/playerSlice';
import type { GameStore } from './slices/types';

export const useGameStore = create<GameStore>((set, get, api) => {
  const existingSaveResult = typeof window !== 'undefined' ? readSaveFromStorage() : null;
  const existingSave = existingSaveResult?.data ?? null;
  const existingSettings = typeof window !== 'undefined' ? readSettingsFromStorage() : null;

  const worldSlice = createWorldSlice(set, get, api);
  const missionSlice = createMissionSlice(set, get, api);
  const playerSlice = createPlayerSlice(set, get, api);

  return {
    ...worldSlice,
    ...missionSlice,
    ...playerSlice,

    // Preserve saved settings fallback when standalone settings key isn't written yet
    settings: existingSettings ?? existingSave?.settings ?? worldSlice.settings,
    hasSave: Boolean(existingSave),
    lastSavedAt: existingSave?.savedAt ?? null,
    migratedFromV1: Boolean(existingSaveResult?.migratedFromV1),

    startNewGame: () => {
      soundEngine.unlock();
      soundEngine.playUiConfirm();
      inputManager.clearAll();
      resetLiveWorldPositions(
        INITIAL_PLAYER_SPAWN.pos,
        INITIAL_PLAYER_SPAWN.yaw,
        INITIAL_BIKE_SPAWN.pos,
        INITIAL_BIKE_SPAWN.yaw,
      );
      liveWorld.inVehicle = false;
      liveWorld.activeVehicleId = null;
      liveWorld.activeVehicleCategory = 'motorcycle';
      liveWorld.activeVehicleHealth = VEHICLE_SPECS.motorcycle.maxHealth;
      liveWorld.activeVehicleMaxHealth = VEHICLE_SPECS.motorcycle.maxHealth;
      liveWorld.activeEngineOn = true;
      liveWorld.vehicles = createInitialFleetMap();
      liveWorld.talkingNpcId = null;
      liveWorld.ambientSubtitle = null;
      npcSimEngine.clearDisturbance();
      npcSimEngine.reset();
      trafficEngine.reset();
      combatSystem.reset();
      crimeSystem.reset();
      policePursuitEngine.reset();

      const chunkRes = chunkManager.update(INITIAL_PLAYER_SPAWN.pos.x, INITIAL_PLAYER_SPAWN.pos.z);
      const primary = MISSIONS[PRIMARY_MISSION_ID];
      const marker = primary.steps[0].markerPos ?? null;
      liveWorld.activeMarkerPos = marker ? { ...marker } : null;

      set({
        phase: 'briefing',
        cameraMode: 'third-person',
        inVehicle: false,
        activeVehicleId: null,
        health: 100,
        money: 1200,
        wantedLevel: 0,
        inventory: {},
        relationships: {},
        activeCharacterId: 'guddu',
        unlockedCharacters: ['guddu', 'bablu'],
        activeMissionId: PRIMARY_MISSION_ID,
        checkpoint: INITIAL_PLAYER_SPAWN,
        missionStepId: primary.steps[0].id,
        completedMissions: [],
        failedMissions: [],
        choices: {},
        storyFlags: {},
        unlockedActivities: [...DEFAULT_UNLOCKED_ACTIVITIES],
        stepProgress: 0,
        stepTimerSec: primary.steps[0].timeLimitSec ?? 0,
        endingId: null,
        failedReason: null,
        rewardsEarned: 0,
        journalOpen: false,
        gameClock: { day: 1, hour: hourFromTimeOfDay(get().settings.timeOfDay), timeScale: 1.0, paused: false },
        weather: 'clear',
        discoveredDistricts: ['main_chowk'],
        chunkStats: chunkRes.stats,
        activeDialogueId: null,
        activeDialogueNodeId: null,
        activeDialogueNpcId: null,
        conversationCounts: {},
        interactionTarget: null,
        activeInteriorId: null,
        activeRoomLabel: null,
        interiorTransitioning: false,
        returnExteriorPos: null,
        settingsOpen: false,
        mapOpen: false,
      });
      get().saveGame(true);
    },

    continueGame: () => {
      const saveResult = readSaveFromStorage();
      if (!saveResult) {
        set({ hasSave: false, lastSavedAt: null, migratedFromV1: false });
        get().pushToast('Saved data was missing or corrupted.', 'danger');
        return false;
      }
      const save = saveResult.data;
      if(saveResult.recovered)get().pushToast('Restored the previous valid save.', 'info');
      const bikeState = save.vehicles.hero_motorcycle ?? {
        pos: INITIAL_BIKE_SPAWN.pos,
        yaw: INITIAL_BIKE_SPAWN.yaw,
        health: 100,
        fuel: 100,
      };
      const inVehicle = Boolean(save.activeVehicleId);
      const hydratedFleet = createInitialFleetMap(save.vehicles,save.activeVehicleId);
      liveWorld.vehicles = hydratedFleet;
      const focusVehId = save.activeVehicleId && hydratedFleet[save.activeVehicleId]
        ? save.activeVehicleId
        : 'hero_motorcycle';
      const focusVeh = hydratedFleet[focusVehId];

      soundEngine.unlock();
      soundEngine.playUiConfirm();
      inputManager.clearAll();
      resetLiveWorldPositions(
        save.playerPos,
        save.playerYaw,
        focusVeh ? { x: focusVeh.x, y: focusVeh.y, z: focusVeh.z } : bikeState.pos,
        focusVeh ? focusVeh.yaw : bikeState.yaw,
      );
      liveWorld.inVehicle = inVehicle;
      liveWorld.activeVehicleId = inVehicle ? focusVehId : null;
      liveWorld.activeVehicleCategory = focusVeh ? focusVeh.category : 'motorcycle';
      liveWorld.activeVehicleHealth = focusVeh ? focusVeh.health : VEHICLE_SPECS.motorcycle.maxHealth;
      liveWorld.activeVehicleMaxHealth = VEHICLE_SPECS[liveWorld.activeVehicleCategory].maxHealth;
      liveWorld.activeEngineOn = liveWorld.activeVehicleHealth > 0;
      liveWorld.talkingNpcId = null;
      trafficEngine.reset();
      combatSystem.loadSaveState(save.weapons);
      crimeSystem.loadSaveState(save.crime, save.wantedLevel);
      policePursuitEngine.reset();

      const origin = inVehicle ? focusVeh : save.playerPos;
      const chunkRes = chunkManager.update(origin.x, origin.z);
      const activeSettings = readSettingsFromStorage() ?? save.settings;
      soundEngine.setSettings(activeSettings.muted, activeSettings.volume);

      const missionDef = MISSIONS[save.missions.activeMissionId] || MISSIONS[PRIMARY_MISSION_ID];
      const step = missionDef.steps.find((s) => s.id === save.missions.activeStepId);
      liveWorld.activeMarkerPos = step?.markerPos ? { ...step.markerPos } : null;

      set({
        phase: 'playing',
        inVehicle,
        activeVehicleId: inVehicle ? focusVehId : null,
        health: save.health,
        money: save.money,
        wantedLevel: save.wantedLevel,
        inventory: save.inventory,
        relationships: save.relationships,
        activeMissionId: missionDef.id,
        checkpoint: save.missions.checkpoint,
        missionStepId: step?.id ?? missionDef.steps[0].id,
        completedMissions: save.missions.completed,
        failedMissions: save.missions.failed,
        unlockedCharacters: save.unlockedCharacters,
        activeCharacterId: save.activeCharacterId,
        choices: save.missions.choices,
        storyFlags: save.missions.storyFlags ?? {},
        unlockedActivities: [...new Set([...DEFAULT_UNLOCKED_ACTIVITIES,...(save.missions.unlockedActivities??[])])],
        stepProgress: save.missions.stepProgress ?? 0,
        stepTimerSec: save.missions.stepTimerSec ?? (step?.timeLimitSec ?? 0),
        endingId: save.missions.endingId ?? null,
        failedReason: null,
        rewardsEarned: save.missions.rewardsEarned ?? 0,
        journalOpen: false,
        gameClock: {
          day: save.world.gameDay,
          hour: save.world.gameHour,
          timeScale: 1.0,
          paused: false,
        },
        weather: save.world.weather,
        discoveredDistricts: save.world.discoveredDistricts,
        chunkStats: chunkRes.stats,
        settings: activeSettings,
        hasSave: true,
        lastSavedAt: save.savedAt,
        migratedFromV1: saveResult.migratedFromV1,
        settingsOpen: false,
        mapOpen: false,
        interactionTarget: null,
        activeInteriorId: null,
        activeRoomLabel: null,
        interiorTransitioning: false,
        returnExteriorPos: null,
        activeDialogueId: null,
        activeDialogueNodeId: null,
        activeDialogueNpcId: null,
      });

      get().pushToast(
        saveResult.migratedFromV1
          ? 'Legacy save migrated to v2. Welcome back.'
          : 'Save loaded. Welcome back to Mirzapur.',
        'gold',
      );
      return true;
    },

    saveGame: (silent = false) => {
      const st = get();
      if(st.phase==='dead'||st.health<=0||st.phase==='title')return false;
      const boarding=boardingCheckpoint();
      const savePos =
        st.activeInteriorId && st.returnExteriorPos
          ? { ...st.returnExteriorPos }
          : { ...liveWorld.playerPos };
      const saveYaw =
        st.activeInteriorId && st.returnExteriorPos
          ? st.returnExteriorYaw
          : liveWorld.playerYaw;
      const savedVehicles: Record<string, VehicleSaveState> = {};
      const fleetKeys = Object.keys(liveWorld.vehicles);
      if (fleetKeys.length > 0) {
        for (const vid of fleetKeys) {
          const lv = liveWorld.vehicles[vid];
          savedVehicles[vid] = {
            pos: { x: lv.x, y: lv.y, z: lv.z },
            yaw: lv.yaw,
            health: lv.health,
            fuel: lv.fuel,
            category: lv.category,
            color: lv.color,
            label: lv.label,
          };
        }
      } else {
        savedVehicles.hero_motorcycle = {
          pos: { ...liveWorld.bikePos },
          yaw: liveWorld.bikeYaw,
          health: liveWorld.activeVehicleHealth,
          fuel: 100,
          category: 'motorcycle',
          color: '#8f241f',
          label: 'Hero Cruiser',
        };
      }
      const data: SaveData = {
        version: 2,
        savedAt: Date.now(),
        playerPos: boarding?.pos??savePos,
        playerYaw: boarding?.yaw??saveYaw,
        activeCharacterId: st.activeCharacterId,
        unlockedCharacters: st.unlockedCharacters,
        activeVehicleId: st.inVehicle ? (st.activeVehicleId ?? 'hero_motorcycle') : null,
        vehicles: savedVehicles,
        health: st.health,
        money: st.money,
        wantedLevel: st.wantedLevel,
        inventory: st.inventory,
        relationships: st.relationships,
        missions: {
          activeMissionId: st.activeMissionId,
          checkpoint: st.checkpoint,
          activeStepId: st.missionStepId,
          completed: st.completedMissions,
          failed: st.failedMissions,
          choices: st.choices,
          storyFlags: st.storyFlags,
          unlockedActivities: st.unlockedActivities,
          stepProgress: st.stepProgress,
          stepTimerSec: st.stepTimerSec,
          endingId: st.endingId,
          rewardsEarned: st.rewardsEarned,
        },
        world: {
          gameDay: st.gameClock.day,
          gameHour: st.gameClock.hour,
          weather: st.weather,
          discoveredDistricts: st.discoveredDistricts,
        },
        weapons: combatSystem.toSaveState(),
        crime: crimeSystem.toSaveState(),
        settings: st.settings,
      };
      if(!writeSaveToStorage(data)){
        get().pushToast('Save failed. Check available browser storage.', 'danger');
        return false;
      }
      writeSettingsToStorage(st.settings);
      set({ hasSave: true, lastSavedAt: data.savedAt });
      if (!silent) {
        soundEngine.playUiConfirm();
        get().pushToast('Progress saved locally.', 'success');
      }
      return true;
    },

    restartMission: () => {
      const state=get();
      const missionId=state.activeMissionId;
      const mission=MISSIONS[missionId];
      if(!mission || missionId==='freeroam' || state.completedMissions.includes(missionId)) {
        state.pushToast('Select an unfinished mission in the journal.', 'info');
        return;
      }
      if(state.inVehicle || state.activeInteriorId || boardingCheckpoint()){
        state.pushToast('Return to the street on foot before restarting.', 'info');
        return;
      }
      inputManager.clearAll();
      const start=state.checkpoint ?? (missionId===PRIMARY_MISSION_ID ? INITIAL_PLAYER_SPAWN :
        {pos:{...liveWorld.playerPos},yaw:liveWorld.playerYaw});
      liveWorld.pendingPlayerTeleport={pos:{...start.pos},yaw:start.yaw};
      Object.assign(liveWorld.playerPos,start.pos);
      liveWorld.cameraYaw=liveWorld.playerYaw=start.yaw;
      liveWorld.playerSpeed=0;
      liveWorld.talkingNpcId=null;
      const chunkRes=chunkManager.update(start.pos.x,start.pos.z);
      const firstStep=mission.steps[0];
      liveWorld.activeMarkerPos = firstStep?.markerPos ? { ...firstStep.markerPos } : null;

      set((st) => ({
        phase: 'briefing',
        inVehicle: false,
        activeVehicleId: null,
        activeMissionId: missionId,
        missionStepId: firstStep?.id ?? 'complete',
        checkpoint: start,
        failedMissions: st.failedMissions.filter((m) => m !== missionId),
        stepProgress: 0,
        stepTimerSec: firstStep?.timeLimitSec ?? 0,
        failedReason: null,
        journalOpen: false,
        mapOpen: false,
        chunkStats: chunkRes.stats,
        interactionTarget: null,
        activeInteriorId: null,
        activeRoomLabel: null,
        interiorTransitioning: false,
        returnExteriorPos: null,
        activeDialogueId: null,
        activeDialogueNodeId: null,
        activeDialogueNpcId: null,
      }));
      get().saveGame(true);
      get().pushToast('Mission reset to the start.', 'info');
    },
  };
});
