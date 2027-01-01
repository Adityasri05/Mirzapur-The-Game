import type { StateCreator } from 'zustand';
import type {
  ActivityId,
  CameraMode,
  CampaignEndingId,
  CharacterId,
  ChunkStats,
  DialogueChoiceEffect,
  DistrictId,
  GameClockState,
  GamePhase,
  GameSettings,
  InteractionTarget,
  MissionId,
  MissionStepId,
  ToastMessage,
  Vec3,
  WeatherType,
} from '../../types/game';

import type { InteriorId } from '../../data/interiors';

export interface WorldSlice {
  phase: GamePhase;
  cameraMode: CameraMode;
  settings: GameSettings;
  settingsOpen: boolean;
  mapOpen: boolean;
  physicsReady: boolean;
  physicsError: string | null;
  gameClock: GameClockState;
  weather: WeatherType;
  discoveredDistricts: DistrictId[];
  chunkStats: ChunkStats;
  activeInteriorId: InteriorId | null;
  activeRoomLabel: string | null;
  interiorTransitioning: boolean;
  returnExteriorPos: Vec3 | null;
  returnExteriorYaw: number;

  setPhase: (phase: GamePhase) => void;
  togglePause: () => void;
  toggleCameraMode: () => void;
  setCameraMode: (mode: CameraMode) => void;
  updateSettings: (partial: Partial<GameSettings>) => void;
  cycleTimeOfDay: () => void;
  setSettingsOpen: (open: boolean) => void;
  setMapOpen: (open: boolean) => void;
  toggleMap: () => void;
  setPhysicsReady: (ready: boolean) => void;
  setPhysicsError: (error: string | null) => void;
  setGameClock: (partial: Partial<GameClockState>) => void;
  advanceGameClock: (deltaHours: number) => void;
  setWeather: (weather: WeatherType) => void;
  updateChunkStats: (stats: ChunkStats) => void;
  enterInterior: (interiorId: InteriorId, exitPos: Vec3, exitYaw: number) => void;
  exitInterior: () => void;
  setActiveRoomLabel: (label: string | null) => void;
  returnToTitle: () => void;
}

export interface MissionSlice {
  activeMissionId: MissionId;
  checkpoint?: {pos: Vec3; yaw: number};
  missionStepId: MissionStepId;
  completedMissions: MissionId[];
  failedMissions: MissionId[];
  choices: Record<string, string>;
  storyFlags: Record<string, boolean>;
  unlockedActivities: ActivityId[];
  stepProgress: number;
  stepTimerSec: number;
  endingId: CampaignEndingId | null;
  failedReason: string | null;
  rewardsEarned: number;
  journalOpen: boolean;
  interactionTarget: InteractionTarget | null;
  activeDialogueId: string | null;
  activeDialogueNodeId: string | null;
  activeDialogueNpcId: string | null;
  conversationCounts: Record<string, number>;

  setInteractionTarget: (target: InteractionTarget | null) => void;
  setJournalOpen: (open: boolean) => void;
  toggleJournal: () => void;
  openDialogue: (npcId: string, dialogueId: string) => void;
  selectDialogueChoice: (choiceId: string) => void;
  closeDialogue: () => void;
  applyEffect: (effect: DialogueChoiceEffect) => void;
  advanceMissionStep: (stepId: MissionStepId) => void;
  advanceStepProgress: (delta: number) => void;
  tickMissionTimer: (dt: number) => void;
  failMission: (reason: string) => void;
  abandonMission: () => void;
  setStoryFlag: (flag: string, value?: boolean) => void;
  completeActivity: (activityId: ActivityId) => boolean;
  startMission: (missionId: MissionId, openBriefing?: boolean) => boolean;
}

export interface PlayerSlice {
  inVehicle: boolean;
  activeVehicleId: string | null;
  health: number;
  maxHealth: number;
  money: number;
  wantedLevel: number;
  inventory: Record<string, number>;
  relationships: Record<string, number>;
  activeCharacterId: CharacterId;
  unlockedCharacters: CharacterId[];
  devToolsOpen: boolean;
  physicsDebug: boolean;
  toasts: ToastMessage[];

  setInVehicle: (inVehicle: boolean, vehicleId?: string | null) => void;
  respawnAtHospital: () => void;
  damagePlayer: (amount: number) => void;
  handlePlayerArrest: (fine: number) => void;
  adjustRelationship: (npcId: string, delta: number) => void;
  toggleDevTools: () => void;
  setPhysicsDebug: (enabled: boolean) => void;
  teleportPlayer: (pos: Vec3, yaw: number) => boolean;
  fastTravelTo: (pointId: string) => boolean;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: number) => void;
}

export interface SessionActions {
  hasSave: boolean;
  lastSavedAt: number | null;
  migratedFromV1: boolean;

  startNewGame: () => void;
  continueGame: () => boolean;
  saveGame: (silent?: boolean) => boolean;
  restartMission: () => void;
}

export type GameStore = WorldSlice & MissionSlice & PlayerSlice & SessionActions;
export type SliceCreator<T> = StateCreator<GameStore, [], [], T>;
