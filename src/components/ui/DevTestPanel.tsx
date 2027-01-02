import {isPointInsideBuilding} from '../../data/worldLayout';
import {stations} from '../../systems/household';
import { useEffect, useState } from 'react';
import { Bug, Car, Clock, MapPin, RotateCcw, Shield, Users, X, Zap } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { CHARACTER_PROFILES } from '../../data/characters';
import { INITIAL_FLEET_VEHICLES, VEHICLE_CATEGORIES, VEHICLE_SPECS } from '../../data/vehicles';
import { WEAPON_SPECS } from '../../data/weapons';
import { MISSIONS } from '../../data/missions';
import { liveWorld } from '../../systems/liveWorld';
import { weatherSystem } from '../../systems/weatherSystem';
import { npcSimEngine } from '../../systems/npcAi';
import { seatRegistry } from '../../systems/seatRegistry';
import { crimeSystem } from '../../systems/crimeSystem';
import { combatSystem } from '../../systems/combatSystem';
import { policePursuitEngine } from '../../systems/policePursuit';
import { DEV_TELEPORT_SPOTS, isDevToolsEnabled } from '../../systems/devMode';
import { DISTRICT_MAP } from '../../world/worldConfig';
import { BUILD_ID } from '../../systems/renderSettings';
import { claimDrivableVehicle } from '../../systems/vehicleRegistry';
import { evaluateAllVehicleIkContacts } from '../../systems/vehicleIk';
import {
  HUMAN_TOUR_CAST,
  toggleHumanArtTour,
  updateHumanArtTour,
  useHumanArtTour,
  type HumanTourView,
} from '../../systems/humanArtTour';
import { clearCollisionLab, resetCollisionDiagnostics } from '../../systems/characterPhysicsStep';
import { isLiveWeatherEnabled, setLiveWeatherEnabled, fetchLiveMirzapurWeather, type OpenMeteoWeatherData } from '../../systems/openMeteoWeather';
import { getPolyHavenManifest, importAllApprovedPolyHavenAssets } from '../../systems/polyHavenImport';
import type { CollisionLabScenarioId } from '../../systems/liveWorld';
import type { VehicleCategory } from '../../types/game';

interface LiveSnapshot {
  px: number;
  py: number;
  pz: number;
  yawDeg: number;
  pSpeed: number;
  bSpeedKmh: number;
  bSpeedMs: number;
  bGear: string;
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  renderer: string;
  npcTotal: number;
  npcActive: number;
  npcMid: number;
  npcNearby: number;
  npcPolicePatrol: number;
  npcNearestName: string;
  npcNearestBehavior: string;
  npcSimActive: number;
  npcSimMid: number;
  vehNearby: number;
  vehActiveTraffic: number;
  vehPooledTraffic: number;
  vehSignalStops: number;
  vehObstacleStops: number;
  vehRecoveries: number;
  vehCollisions: number;
  vehDisplayName: string;
  vehHealth: number;
  vehMaxHealth: number;
  vehEngineOn: boolean;
  cWeapon: string;
  cAmmo: string;
  cCond: number;
  cStam: number;
  cActiveNpc: number;
  cHostile: number;
  cSurr: number;
  cCover: number;
  pPhase: string;
  pHeat: number;
  pSusp: number;
  pUnits: number;
  pRoadblocks: number;
  pEvidence: number;
  pArrestPct: number;
  pHostility: number;
  pTripathiRep: number;
  pShuklaRep: number;
  activeDrivers: number;
  movingNoDriver: number;
  seatsOccupied: number;
  seatsTotal: number;
  doubleSeated: number;
  parkedColliders: number;
  trafficColliders: number;
  npcColliders: number;
  playerContacts: number;
  stumbles: number;
  knockdowns: number;
  labScenario: CollisionLabScenarioId | null;
  diagSource: string;
  diagBodyType: string;
  diagPreSpeed: number;
  diagClosingSpeed: number;
  diagEvents: number;
  diagRapierEvents: number;
  diagReaction: string;
  diagPoseMode: string;
  diagTorsoTiltDeg: number;
  diagInputLocked: boolean;
  diagLastHitAt: number | null;
  diagFallAt: number | null;
  diagRecovAt: number | null;
  diagRestoredAt: number | null;
}

function readSnapshot(): LiveSnapshot {
  const ns = liveWorld.npcStats;
  const ts = liveWorld.trafficStats;
  const cs = liveWorld.combatStats;
  const ps = liveWorld.policeStats;
  const spec = VEHICLE_SPECS[liveWorld.activeVehicleCategory] ?? VEHICLE_SPECS.motorcycle;
  const wSpec = WEAPON_SPECS[cs.equippedWeaponId] ?? WEAPON_SPECS.fists;
  return {
    px: liveWorld.playerPos.x,
    py: liveWorld.playerPos.y,
    pz: liveWorld.playerPos.z,
    yawDeg: Math.round((liveWorld.playerYaw * 180) / Math.PI),
    pSpeed: liveWorld.playerSpeed,
    bSpeedKmh: liveWorld.bikeSpeedKmh,
    bSpeedMs: Math.abs(liveWorld.bikeSpeed),
    bGear: liveWorld.bikeGear,
    fps: liveWorld.fps,
    frameMs: liveWorld.frameMs,
    drawCalls: liveWorld.drawCalls,
    triangles: liveWorld.triangles,
    renderer: liveWorld.webglRenderer || '—',
    npcTotal: ns.totalSpawned,
    npcActive: ns.activeCount,
    npcMid: ns.midCount,
    npcNearby: ns.nearbyCount,
    npcPolicePatrol: ns.policePatrolCount,
    npcNearestName: ns.nearestNpcName,
    npcNearestBehavior: ns.nearestNpcBehavior,
    npcSimActive: ns.simDistanceActive,
    npcSimMid: ns.simDistanceMid,
    vehNearby: ts.nearbyVehicleCount,
    vehActiveTraffic: ts.activeTrafficCount,
    vehPooledTraffic: ts.pooledTrafficTotal,
    vehSignalStops: ts.stoppedAtSignalCount,
    vehObstacleStops: ts.stoppedForObstacleCount,
    vehRecoveries: ts.recoveryCount,
    vehCollisions: ts.collisionCount,
    vehDisplayName: spec.displayName,
    vehHealth: liveWorld.activeVehicleHealth,
    vehMaxHealth: liveWorld.activeVehicleMaxHealth,
    vehEngineOn: liveWorld.activeEngineOn,
    cWeapon: wSpec.shortName,
    cAmmo: wSpec.category === 'firearm' ? `${cs.ammoInMag}/${cs.reserveAmmo}` : 'melee',
    cCond: cs.condition,
    cStam: cs.stamina,
    cActiveNpc: cs.activeCombatNpcCount,
    cHostile: cs.hostileNpcCount,
    cSurr: cs.surrenderedNpcCount,
    cCover: cs.coverNpcCount,
    pPhase: ps.phase,
    pHeat: ps.wantedHeat,
    pSusp: ps.suspicion,
    pUnits: ps.activePursuitVehicles,
    pRoadblocks: ps.activeRoadblocks,
    pEvidence: ps.evidenceCount,
    pArrestPct: Math.round(ps.arrestProgress * 100),
    pHostility: ps.districtHostility,
    pTripathiRep: ps.tripathiRep,
    pShuklaRep: ps.shuklaRep,
    activeDrivers: ts.activeDriverCount ?? 0,
    movingNoDriver: ts.movingWithoutDriverCount ?? 0,
    seatsOccupied: seatRegistry.getStats().occupiedSeats,
    seatsTotal: seatRegistry.getStats().totalSeats,
    doubleSeated: seatRegistry.getStats().doubleOccupancyCount,
    parkedColliders: liveWorld.contactStats.parkedCollidersActive,
    trafficColliders: liveWorld.contactStats.trafficCollidersActive,
    npcColliders: liveWorld.contactStats.npcCollidersActive,
    playerContacts: liveWorld.contactStats.playerContacts,
    stumbles: liveWorld.contactStats.stumblesTriggered,
    knockdowns: liveWorld.contactStats.knockdownsTriggered,
    labScenario: liveWorld.collisionLab.activeScenario,
    diagSource: liveWorld.collisionDiag.source,
    diagBodyType: liveWorld.collisionDiag.bodyType,
    diagPreSpeed: liveWorld.collisionDiag.preContactSpeed,
    diagClosingSpeed: liveWorld.collisionDiag.normalClosingSpeed,
    diagEvents: liveWorld.collisionDiag.eventCount,
    diagRapierEvents: liveWorld.collisionDiag.rapierEventCount,
    diagReaction: liveWorld.collisionDiag.reaction,
    diagPoseMode: liveWorld.collisionDiag.poseMode,
    diagTorsoTiltDeg: liveWorld.collisionDiag.torsoTiltDeg,
    diagInputLocked: liveWorld.collisionDiag.inputLocked,
    diagLastHitAt: liveWorld.collisionDiag.lastHitAt,
    diagFallAt: liveWorld.collisionDiag.fallStartedAt,
    diagRecovAt: liveWorld.collisionDiag.recoverStartedAt,
    diagRestoredAt: liveWorld.collisionDiag.restoredAt,
  };
}

let cachedIkSummary: { passCount: number; total: number; maxErrMm: number } | null = null;
function getIkSummary() {
  if (!cachedIkSummary) {
    const reports = evaluateAllVehicleIkContacts();
    const passCount = reports.filter((r) => r.valid).length;
    const maxErrM = reports.reduce(
      (mx, r) => Math.max(mx, r.leftHandErrorM, r.rightHandErrorM, r.leftFootErrorM, r.rightFootErrorM),
      0,
    );
    cachedIkSummary = {
      passCount,
      total: reports.length,
      maxErrMm: Math.round(maxErrM * 10000) / 10,
    };
  }
  return cachedIkSummary;
}

/**
 * Developer-only testing overlay toggled via F2.
 * Completely disabled in normal production player builds unless `?dev=1` is passed.
 */
export function DevTestPanel() {
  const devToolsOpen = useGameStore((s) => s.devToolsOpen);
  const toggleDevTools = useGameStore((s) => s.toggleDevTools);
  const phase = useGameStore((s) => s.phase);
  const activeCharacterId = useGameStore((s) => s.activeCharacterId);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const inVehicle = useGameStore((s) => s.inVehicle);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const missionStepId = useGameStore((s) => s.missionStepId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const wantedLevel = useGameStore((s) => s.wantedLevel);
  const physicsDebug = useGameStore((s) => s.physicsDebug);
  const physicsReady = useGameStore((s) => s.physicsReady);
  const chunkStats = useGameStore((s) => s.chunkStats);
  const gameClock = useGameStore((s) => s.gameClock);
  const weather = useGameStore((s) => s.weather);
  const setWeather = useGameStore((s) => s.setWeather);
  const showPerfMonitor = useGameStore((s) => s.settings.showPerfMonitor);
  const setPhysicsDebug = useGameStore((s) => s.setPhysicsDebug);
  const setGameClock = useGameStore((s) => s.setGameClock);
  const advanceGameClock = useGameStore((s) => s.advanceGameClock);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const insideHome=useGameStore(s=>s.activeInteriorId==='player_home');
  const teleportPlayer = useGameStore((s) => s.teleportPlayer);
  const restartMission = useGameStore((s) => s.restartMission);

  const [snap, setSnap] = useState<LiveSnapshot>(() => readSnapshot());
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [liveWeatherOn, setLiveWeatherOn] = useState(() => isLiveWeatherEnabled());
  const [weatherData, setWeatherData] = useState<OpenMeteoWeatherData | null>(null);
  const [polyManifest, setPolyManifest] = useState(() => getPolyHavenManifest());
  const [importingAssets, setImportingAssets] = useState(false);
  const humanTour = useHumanArtTour();

  const enabled = isDevToolsEnabled();

  useEffect(() => {
    if (!devToolsOpen && humanTour.active) {
      toggleHumanArtTour(false);
    }
  }, [devToolsOpen, humanTour.active]);

  useEffect(() => {
    if (!enabled || !devToolsOpen) return;
    setSnap(readSnapshot());
    const id = window.setInterval(() => setSnap(readSnapshot()), 160);
    return () => window.clearInterval(id);
  }, [enabled, devToolsOpen]);

  if (!enabled || !devToolsOpen) return null;

  const mission = MISSIONS[activeMissionId];
  const step = mission?.steps.find((s) => s.id === missionStepId);
  const profile = CHARACTER_PROFILES[activeCharacterId];
  const district = DISTRICT_MAP[chunkStats.districtId];
  const hh = Math.floor(gameClock.hour);
  const mm = Math.floor((gameClock.hour - hh) * 60);
  const clockLabel = `Day ${gameClock.day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  return (
    <div className="fixed top-4 right-4 z-50 w-[312px] max-h-[calc(100vh-2rem)] overflow-y-auto bg-[#12100e]/95 border border-[#d9a441]/55 rounded p-3.5 text-xs text-[#ece3d1] font-mono pointer-events-auto shadow-2xl space-y-3">
      <div className="flex items-center justify-between border-b border-white/12 pb-2">
        <div className="flex items-center gap-2 text-[#d9a441] font-semibold tracking-wider">
          <Bug className="w-3.5 h-3.5" />
          <span>DEV ({BUILD_ID})</span>
        </div>
        <button
          type="button"
          onClick={toggleDevTools}
          aria-label="Close dev panel"
          className="h-6 w-6 flex items-center justify-center rounded border border-white/15 hover:border-[#d9a441] text-[#b7aa94] hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live telemetry */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
        <span className="text-[#9e917b]">FPS / Frame</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {snap.fps} ({snap.frameMs.toFixed(1)} ms)
        </span>

        <span className="text-[#9e917b]">Phase / Physics</span>
        <span className="text-right text-[#f2e8d5]">
          {phase} / {physicsReady ? 'OK' : 'LOAD'}
        </span>

        <span className="text-[#9e917b]">Position</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {snap.px.toFixed(1)}, {snap.py.toFixed(1)}, {snap.pz.toFixed(1)}
        </span>

        <span className="text-[#9e917b]">Yaw / Mode</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {snap.yawDeg}° · {cameraMode === 'first-person' ? '1P' : '3P'}
        </span>

        <span className="text-[#9e917b]">Character</span>
        <span className="text-right text-[#f2e8d5] truncate">{profile?.name ?? activeCharacterId}</span>

        <span className="text-[#9e917b]">Player Speed</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {snap.pSpeed.toFixed(2)} m/s
        </span>

        <span className="text-[#9e917b]">Vehicle Speed</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {snap.bSpeedKmh} km/h ({snap.bGear}){inVehicle ? ' *' : ''}
        </span>

        <span className="text-[#9e917b]">Wanted Level</span>
        <span className="text-right tabular-nums text-[#e5887c]">{wantedLevel} / 5</span>

        <span className="text-[#9e917b]">Active Chunk</span>
        <span className="text-right tabular-nums text-[#d9a441]">
          ({chunkStats.activeChunkKey})
        </span>

        <span className="text-[#9e917b]">District</span>
        <span className="text-right text-[#f2e8d5] truncate">
          {district?.shortLabel ?? chunkStats.districtId}
        </span>

        <span className="text-[#9e917b]">Loaded Chunks</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {chunkStats.loadedTotal}/{chunkStats.totalChunks} ({chunkStats.detailCount}/{chunkStats.midCount}/{chunkStats.farCount})
        </span>

        <span className="text-[#9e917b]">Colliders</span>
        <span className="text-right tabular-nums text-[#f2e8d5]">
          {chunkStats.spatialColliderCount} (+{chunkStats.streamedColliderCount})
        </span>

        <span className="text-[#9e917b]">Draws / Tris</span>
        <span className="text-right tabular-nums text-[#b9ab94]">
          {snap.drawCalls} / {Math.round(snap.triangles / 1000)}k
        </span>
      </div>

      {/* NPC AI & Dialogue telemetry (Milestone 3A) */}
      <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
        <div className="flex items-center justify-between text-[#d9a441] text-[10px] tracking-wider">
          <span className="flex items-center gap-1.5">
            <Users className="w-3 h-3" />
            NPC SIMULATION
          </span>
          <button
            type="button"
            onClick={() =>
              npcSimEngine.triggerDisturbance(liveWorld.playerPos.x, liveWorld.playerPos.z, 26, 'test', 7)
            }
            className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#c8372d]/60 bg-[#2a1615] hover:border-[#c8372d] text-[#f2b5ae] text-[10px] cursor-pointer"
          >
            <Zap className="w-2.5 h-2.5" />
            Test Disturbance
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          <span className="text-[#9e917b]">Active / Spawned</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">
            {snap.npcActive} / {snap.npcTotal} (mid {snap.npcMid})
          </span>
          <span className="text-[#9e917b]">Nearby (≤14m)</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">{snap.npcNearby}</span>
          <span className="text-[#9e917b]">Police Patrols</span>
          <span className="text-right tabular-nums text-[#93c5fd]">{snap.npcPolicePatrol}</span>
          <span className="text-[#9e917b]">Sim Distance</span>
          <span className="text-right tabular-nums text-[#b9ab94]">
            {snap.npcSimActive}m / {snap.npcSimMid}m
          </span>
          <span className="text-[#9e917b]">Nearest Behavior</span>
          <span className="text-right text-[#f2e8d5] truncate" title={snap.npcNearestName}>
            {snap.npcNearestBehavior} ({snap.npcNearestName.split(' ')[0]})
          </span>
          <span className="text-[#9e917b]">Conversation ID</span>
          <span className="text-right text-[#d9a441] truncate">{activeDialogueId ?? 'none'}</span>
        </div>
      </div>

      {/* Vehicle Fleet & Traffic telemetry (Milestone 3B) */}
      <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
        <div className="flex items-center gap-1.5 text-[#d9a441] text-[10px] tracking-wider">
          <Car className="w-3 h-3" />
          VEHICLE &amp; TRAFFIC
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          <span className="text-[#9e917b]">Current Type</span>
          <span className="text-right text-[#f2e8d5] truncate">
            {inVehicle ? snap.vehDisplayName : 'On foot'}
          </span>
          <span className="text-[#9e917b]">Health / Engine</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">
            {inVehicle
              ? `${snap.vehHealth}/${snap.vehMaxHealth} · ${snap.vehEngineOn ? 'ON' : 'OFF'}`
              : '—'}
          </span>
          <span className="text-[#9e917b]">Nearby (≤40m)</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">{snap.vehNearby}</span>
          <span className="text-[#9e917b]">Active Traffic</span>
          <span className="text-right tabular-nums text-[#5ec2b7]">
            {snap.vehActiveTraffic} / {snap.vehPooledTraffic}
          </span>
          <span className="text-[#9e917b]">Signal / Obs Stops</span>
          <span className="text-right tabular-nums text-[#b9ab94]">
            {snap.vehSignalStops} / {snap.vehObstacleStops}
          </span>
          <span className="text-[#9e917b]">Recov / Collisions</span>
          <span className="text-right tabular-nums text-[#e5887c]">
            {snap.vehRecoveries} / {snap.vehCollisions}
          </span>
          <span className="text-[#9e917b]">Drivers / Ghost</span>
          <span className="text-right tabular-nums text-[#5ec2b7]">
            {snap.activeDrivers} / {snap.movingNoDriver}
          </span>
          <span className="text-[#9e917b]">Seats (Occ / Dbl)</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">
            {snap.seatsOccupied}/{snap.seatsTotal} ({snap.doubleSeated})
          </span>
          <span className="text-[#9e917b]">Rapier (P/T/N)</span>
          <span className="text-right tabular-nums text-[#d9a441]">
            {snap.parkedColliders} / {snap.trafficColliders} / {snap.npcColliders}
          </span>
          <span className="text-[#9e917b]">Contacts / Stm / KD</span>
          <span className="text-right tabular-nums text-[#e5887c]">
            {snap.playerContacts} / {snap.stumbles} / {snap.knockdowns}
          </span>
          <span className="text-[#9e917b]">Driver IK (8-Class)</span>
          <span className="text-right tabular-nums text-[#5ec2b7]">
            {getIkSummary().passCount}/{getIkSummary().total} ({getIkSummary().maxErrMm}mm)
          </span>
        </div>
      </div>

      {/* Combat, Gang Warfare & Police AI telemetry (Milestone 4) */}
      <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
        <div className="flex items-center justify-between text-[#d9a441] text-[10px] tracking-wider">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3 h-3" />
            COMBAT &amp; POLICE
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const next = Math.min(5, crimeSystem.wantedLevel + 1);
                crimeSystem.forceWantedLevel(next, liveWorld.playerPos.x, liveWorld.playerPos.z);
                useGameStore.setState({ wantedLevel: next });
              }}
              className="px-1.5 py-0.5 rounded border border-[#c8372d]/60 bg-[#2a1615] hover:border-[#c8372d] text-[#f2b5ae] text-[9px] cursor-pointer"
            >
              +1★
            </button>
            <button
              type="button"
              onClick={() => {
                crimeSystem.clearWanted();
                policePursuitEngine.reset();
                useGameStore.setState({ wantedLevel: 0 });
              }}
              className="px-1.5 py-0.5 rounded border border-white/15 bg-[#1c1916] hover:border-[#d9a441] text-[#b9ab94] text-[9px] cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => combatSystem.refillAllAmmo()}
              className="px-1.5 py-0.5 rounded border border-white/15 bg-[#1c1916] hover:border-[#5ec2b7] text-[#5ec2b7] text-[9px] cursor-pointer"
            >
              Ammo
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          <span className="text-[#9e917b]">Weapon / Ammo</span>
          <span className="text-right text-[#f2e8d5]">
            {snap.cWeapon} ({snap.cAmmo})
          </span>
          <span className="text-[#9e917b]">Cond / Stamina</span>
          <span className="text-right tabular-nums text-[#b9ab94]">
            {snap.cCond}% / {snap.cStam}
          </span>
          <span className="text-[#9e917b]">Combat / Hostile</span>
          <span className="text-right tabular-nums text-[#e5887c]">
            {snap.cActiveNpc} / {snap.cHostile} (cov {snap.cCover})
          </span>
          <span className="text-[#9e917b]">Police Phase</span>
          <span className="text-right text-[#93c5fd] uppercase">{snap.pPhase}</span>
          <span className="text-[#9e917b]">Heat / Suspicion</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">
            {snap.pHeat} / {snap.pSusp}%
          </span>
          <span className="text-[#9e917b]">Units / Roadblocks</span>
          <span className="text-right tabular-nums text-[#f59e0b]">
            {snap.pUnits} / {snap.pRoadblocks} (ev {snap.pEvidence})
          </span>
          <span className="text-[#9e917b]">Arrest / Hostility</span>
          <span className="text-right tabular-nums text-[#b9ab94]">
            {snap.pArrestPct}% / {snap.pHostility}%
          </span>
          <span className="text-[#9e917b]">TRP / SHK Rep</span>
          <span className="text-right tabular-nums text-[#d9a441]">
            {snap.pTripathiRep} / {snap.pShuklaRep}
          </span>
        </div>
      </div>

      {/* Game clock */}
      <div className="border-t border-white/10 pt-2 space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[#9e917b]">
            <Clock className="w-3 h-3 text-[#d9a441]" />
            {clockLabel}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => advanceGameClock(1)}
              className="px-1.5 py-0.5 rounded border border-white/15 bg-[#1c1916] hover:border-[#d9a441] text-[10px] cursor-pointer"
            >
              +1h
            </button>
            <button
              type="button"
              onClick={() => advanceGameClock(6)}
              className="px-1.5 py-0.5 rounded border border-white/15 bg-[#1c1916] hover:border-[#d9a441] text-[10px] cursor-pointer"
            >
              +6h
            </button>
            <button
              type="button"
              onClick={() => setGameClock({ paused: !gameClock.paused })}
              className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                gameClock.paused
                  ? 'border-[#d9a441] text-[#d9a441]'
                  : 'border-white/15 text-[#b9ab94]'
              }`}
            >
              {gameClock.paused ? 'Resume' : 'Hold'}
            </button>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[#9e917b]">Weather</span>
            <span className="text-[10px] font-mono text-[#c5b9a5]">
              Grip {Math.round(weatherSystem.traction * 100)}% · Vis {Math.round(weatherSystem.visibilityMeters)}m
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(['clear', 'haze', 'fog', 'rain', 'monsoon'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  setWeather(w);
                  weatherSystem.setWeatherImmediate(w);
                }}
                className={`px-1.5 py-0.5 rounded border text-[10px] capitalize cursor-pointer ${
                  weather === w
                    ? 'border-[#d9a441] text-[#d9a441] bg-[#2a2216]'
                    : 'border-white/15 text-[#b9ab94] bg-[#1c1916]'
                }`}
              >
                {w}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                weatherSystem.triggerLightningStrike(liveWorld.playerPos.x, liveWorld.playerPos.z, false)
              }
              className="px-1.5 py-0.5 rounded border border-sky-400/40 text-sky-300 bg-[#14202c] hover:bg-[#1a2c3d] text-[10px] cursor-pointer"
            >
              Strike
            </button>
          </div>
        </div>
      </div>

      {/* Mission readout */}
      <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
        <div className="text-[#9e917b]">
          Mission: <span className="text-[#d9a441]">{activeMissionId}</span> ·{' '}
          <span className="text-[#f2e8d5]">{missionStepId}</span>
        </div>
        <div className="text-[#d6cbb7] leading-snug">
          {step ? `${step.title} — ${step.objective}` : 'No active step'}
        </div>
      </div>

      {/* Renderer note */}
      <div className="border-t border-white/10 pt-2 text-[10px] text-[#8f836f] truncate" title={snap.renderer}>
        GL: {snap.renderer}
      </div>

      {/* Toggles */}
      <div className="border-t border-white/10 pt-2 space-y-1.5 text-[11px]">
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>Physics Collider Debug</span>
          <input
            type="checkbox"
            checked={physicsDebug}
            onChange={(e) => setPhysicsDebug(e.target.checked)}
            className="accent-[#d9a441] cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>HUD Perf Monitor</span>
          <input
            type="checkbox"
            checked={showPerfMonitor}
            onChange={(e) => updateSettings({ showPerfMonitor: e.target.checked })}
            className="accent-[#d9a441] cursor-pointer"
          />
        </label>
      </div>

      {/* R7 Human Art Tour (opt-in neutral daylight inspection stage, zero save mutation) */}
      <div className="border-t border-white/10 pt-2 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] tracking-wider text-[#d9a441]">
          <span className="flex items-center gap-1.5">
            <Users className="w-3 h-3" />
            R7 HUMAN ART TOUR
          </span>
          <button
            type="button"
            onClick={() => toggleHumanArtTour()}
            className={`px-2 py-0.5 rounded border text-[9px] font-semibold cursor-pointer ${
              humanTour.active
                ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
                : 'border-[#d9a441]/55 bg-[#2a2114] text-[#f2e8d5]'
            }`}
          >
            {humanTour.active ? 'Exit Studio' : 'Open Studio'}
          </button>
        </div>
        {humanTour.active && (
          <div className="space-y-1.5 rounded border border-white/12 bg-[#171411] p-2">
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => updateHumanArtTour({ showAllLineup: true })}
                className={`px-1.5 py-0.5 rounded border text-[9px] cursor-pointer ${
                  humanTour.showAllLineup
                    ? 'border-[#d9a441] bg-[#2c2213] text-[#f5d388]'
                    : 'border-white/15 bg-[#1c1916] text-[#b9ab94]'
                }`}
              >
                All 5 Cast
              </button>
              {HUMAN_TOUR_CAST.map((member, idx) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => updateHumanArtTour({ showAllLineup: false, castIndex: idx })}
                  className={`px-1.5 py-0.5 rounded border text-[9px] cursor-pointer ${
                    !humanTour.showAllLineup && humanTour.castIndex === idx
                      ? 'border-[#d9a441] bg-[#2c2213] text-[#f5d388]'
                      : 'border-white/15 bg-[#1c1916] text-[#b9ab94]'
                  }`}
                >
                  {member.label.split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['face', 'Face CU'],
                  ['front', 'Full Body'],
                  ['side_back', 'Side/Back'],
                  ['walk', 'Walk'],
                  ['sit', 'Seated'],
                  ['action', 'Jump/Fall'],
                  ['vehicle_ik', 'Driver IK'], ['talk','Speaking'],['run','Running'],['stand_up','Stand up'],['mount','Mount pose'],['dismount','Dismount pose'],
                ] as Array<[HumanTourView, string]>
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() =>
                    updateHumanArtTour({
                      view: v,
                      showAllLineup: v === 'face' || v === 'side_back' || v === 'vehicle_ik' ? false : humanTour.showAllLineup,
                    })
                  }
                  className={`px-1 py-1 rounded border text-[9px] truncate cursor-pointer ${
                    humanTour.view === v
                      ? 'border-sky-400/70 bg-[#142333] text-sky-200'
                      : 'border-white/15 bg-[#1c1916] text-[#dcd1bd]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {humanTour.view==='vehicle_ik'&&<div className="grid grid-cols-4 gap-1">
              {(['motorcycle','scooter','auto','sedan','suv','jeep','pickup','truck'] as VehicleCategory[]).map(vehicle=>
                <button type="button" className="text-xs" aria-pressed={vehicle===humanTour.vehicle}
                  key={vehicle} onClick={()=>updateHumanArtTour({vehicle})}>IK {vehicle}</button>)}
            </div>}
          </div>
        )}
      </div>

      {/* R8 Collision & Knockdown QA Lab (transient, non-saving) */}
      <div className="border-t border-white/10 pt-2 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] tracking-wider text-[#d9a441]">
          <span className="flex items-center gap-1.5">
            <Zap className="w-3 h-3" />
            R8 COLLISION LAB
          </span>
          <button
            type="button"
            onClick={() => {
              clearCollisionLab((pos, yaw) => teleportPlayer(pos, yaw));
              resetCollisionDiagnostics();
            }}
            className="px-2 py-0.5 rounded border border-white/20 bg-[#241b14] hover:border-[#d9a441] text-[9px] text-[#f2e8d5] cursor-pointer"
          >
            Return to Play
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              ['walk_auto', 'Walk → Auto'],
              ['sprint_sedan', 'Sprint → Sedan'],
              ['veh_slow_hit', 'Veh Slow Hit'],
              ['veh_med_hit', 'Veh Med Hit'],
              ['npc_contact', 'Veh → NPC Hit'],
            ] as Array<[CollisionLabScenarioId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                const lab = liveWorld.collisionLab;
                if (!lab.restorePos) {
                  lab.restorePos = { ...liveWorld.playerPos };
                  lab.restoreYaw = liveWorld.playerYaw;
                }
                if (useGameStore.getState().inVehicle) {
                  useGameStore.getState().setInVehicle(false, null);
                }
                resetCollisionDiagnostics();
                liveWorld.playerImpactLeanTimer = 0;
                liveWorld.playerKnockdownTimer = 0;
                liveWorld.playerRecoverTimer = 0;
                liveWorld.playerStumbleTimer = 0;
                liveWorld.playerKnockback.x = 0;
                liveWorld.playerKnockback.z = 0;
                lab.activeScenario = id;
                lab.elapsedSec = 0;
                lab.autoMove.active = false;
                lab.simVehicle.active = false;
                lab.simVehicle.speed = 0;
                lab.simVehicle.hitTriggered = false;
                lab.simVehicle.postHitTimer = 0;
                lab.npcTargetId = null;

                if (id === 'walk_auto') {
                  // Approach parked Chowk Auto from unobstructed north road (26.8, 2.6) -> (26.8, 7.4)
                  teleportPlayer({ x: 26.8, y: 0, z: 2.6 }, Math.PI);
                  lab.autoMove = { active: true, dirX: 0, dirZ: 1, sprint: false, stopOnContact: true };
                } else if (id === 'sprint_sedan') {
                  // Straight sprint west along unobstructed road shoulder (-16.8, 7.2) -> (-24.5, 7.2) Market Sedan
                  teleportPlayer({ x: -16.8, y: 0, z: 7.2 }, Math.PI * 0.5);
                  lab.autoMove = { active: true, dirX: -1, dirZ: 0, sprint: true, stopOnContact: true };
                } else if (id === 'veh_slow_hit') {
                  // Stationary player on main Chowk road; lab sedan hits at 2.9 m/s (stumble)
                  teleportPlayer({ x: 2.0, y: 0, z: -2.5 }, Math.PI * 0.5);
                  lab.simVehicle = {
                    active: true,
                    id: 'lab_sedan_slow',
                    category: 'sedan',
                    label: 'Lab Sedan (Slow)',
                    color: '#32485c',
                    x: -6.5,
                    z: -2.5,
                    yaw: -Math.PI * 0.5,
                    speed: 2.9,
                    targetSpeed: 2.9,
                    maxRunSec: 4.5,
                    hitTriggered: false,
                    postHitTimer: 0,
                  };
                } else if (id === 'veh_med_hit') {
                  // Stationary player on main Chowk road; lab sedan hits at 7.8 m/s (knockdown + recover)
                  teleportPlayer({ x: 2.0, y: 0, z: -2.5 }, Math.PI * 0.5);
                  lab.simVehicle = {
                    active: true,
                    id: 'lab_sedan_fast',
                    category: 'sedan',
                    label: 'Lab Sedan (Fast)',
                    color: '#7c2b26',
                    x: -9.5,
                    z: -2.5,
                    yaw: -Math.PI * 0.5,
                    speed: 7.8,
                    targetSpeed: 7.8,
                    maxRunSec: 3.5,
                    hitTriggered: false,
                    postHitTimer: 0,
                  };
                } else if (id === 'npc_contact') {
                  // Position Chowk walker on clear intersection road & strike with lab sedan while player watches
                  const npc = npcSimEngine.byId.get('npc_walker_road');
                  if (npc) {
                    npc.x = 18.0;
                    npc.z = -2.5;
                    npc.yaw = 0;
                    npc.hitStunTimer = 0;
                    npc.knockdownTimer = 0;
                    npc.recoverTimer = 0;
                    npc.defeated = false;
                  }
                  lab.npcTargetId = 'npc_walker_road';
                  teleportPlayer({ x: 18.0, y: 0, z: -6.2 }, Math.PI);
                  lab.simVehicle = {
                    active: true,
                    id: 'lab_sedan_npc',
                    category: 'sedan',
                    label: 'Lab Sedan (NPC)',
                    color: '#8f241f',
                    x: 8.2,
                    z: -2.5,
                    yaw: -Math.PI * 0.5,
                    speed: 8.0,
                    targetSpeed: 8.0,
                    maxRunSec: 3.5,
                    hitTriggered: false,
                    postHitTimer: 0,
                  };
                }
              }}
              className={`px-1.5 py-1 rounded border text-[9px] truncate cursor-pointer ${
                snap.labScenario === id
                  ? 'border-[#d9a441] bg-[#2c2213] text-[#f5d388]'
                  : 'border-white/15 bg-[#1c1916] hover:border-[#d9a441]/60 text-[#e8decb]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="rounded border border-white/12 bg-[#171411] p-2 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
          <span className="text-[#9e917b]">Source / Body</span>
          <span className="text-right text-[#f2e8d5] truncate" title={`${snap.diagSource} (${snap.diagBodyType})`}>
            {snap.diagSource} · {snap.diagBodyType}
          </span>
          <span className="text-[#9e917b]">PreSpeed / v_n</span>
          <span className="text-right tabular-nums text-[#f2e8d5]">
            {snap.diagPreSpeed.toFixed(1)} / {snap.diagClosingSpeed.toFixed(1)} m/s
          </span>
          <span className="text-[#9e917b]">Events (Tot / Rapier)</span>
          <span className="text-right tabular-nums text-[#5ec2b7]">
            {snap.diagEvents} / {snap.diagRapierEvents}
          </span>
          <span className="text-[#9e917b]">Reaction / Locked</span>
          <span className="text-right tabular-nums text-[#e5887c]">
            {snap.diagReaction} · {snap.diagInputLocked ? 'LOCKED' : 'free'}
          </span>
          <span className="text-[#9e917b]">Pose / Torso Tilt</span>
          <span className="text-right tabular-nums text-[#d9a441]">
            {snap.diagPoseMode} ({snap.diagTorsoTiltDeg}°)
          </span>
          <span className="text-[#9e917b]">Hit → Fall → Rec → OK</span>
          <span className="text-right tabular-nums text-[#b9ab94]">
            {snap.diagLastHitAt !== null ? snap.diagLastHitAt.toFixed(1) : '—'}/
            {snap.diagFallAt !== null ? snap.diagFallAt.toFixed(1) : '—'}/
            {snap.diagRecovAt !== null ? snap.diagRecovAt.toFixed(1) : '—'}/
            {snap.diagRestoredAt !== null ? snap.diagRestoredAt.toFixed(1) : '—'}
          </span>
        </div>
      </div>

      {/* R9 API & Material Tour (Open-Meteo Weather & Poly Haven CC0 PBR Assets) */}
      <div className="border-t border-white/10 pt-2 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] tracking-wider text-[#d9a441]">
          <span className="flex items-center gap-1.5">
            <Zap className="w-3 h-3 text-[#5ec2b7]" />
            R9 API &amp; PBR TOUR
          </span>
          <button
            type="button"
            disabled={importingAssets}
            onClick={async () => {
              setImportingAssets(true);
              await importAllApprovedPolyHavenAssets();
              setPolyManifest(getPolyHavenManifest());
              setImportingAssets(false);
            }}
            className="px-2 py-0.5 rounded border border-[#5ec2b7]/60 bg-[#142624] hover:border-[#5ec2b7] text-[9px] text-[#5ec2b7] cursor-pointer"
          >
            {importingAssets ? 'Importing CC0...' : 'Import Poly Haven PBR'}
          </button>
        </div>
        <div className="space-y-1 text-[10px]">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[#f2e8d5]">Live Mirzapur Weather (Open-Meteo)</span>
            <input
              type="checkbox"
              checked={liveWeatherOn}
              onChange={async (e) => {
                const val = e.target.checked;
                setLiveWeatherOn(val);
                setLiveWeatherEnabled(val);
                if (val) {
                  const w = await fetchLiveMirzapurWeather(true);
                  setWeatherData(w);
                }
              }}
              className="accent-[#d9a441] cursor-pointer"
            />
          </label>
          {liveWeatherOn && (
            <div className="rounded border border-white/12 bg-[#171411] p-1.5 space-y-0.5 text-[9px] text-[#b9ab94]">
              <div className="flex justify-between">
                <span>Status: <span className="text-[#5ec2b7]">{weatherData?.sourceStatus ?? 'active'}</span></span>
                <span>Temp: <span className="text-[#f2e8d5]">{weatherData?.temperature2m ?? 29.5}°C</span></span>
              </div>
              <div className="text-[8px] text-[#8f836f]">
                Weather data: Open-Meteo (CC BY 4.0)
              </div>
            </div>
          )}
          <div className="rounded border border-white/12 bg-[#171411] p-1.5 space-y-1">
            <div className="flex justify-between text-[9px] text-[#d9a441]">
              <span>Poly Haven CC0 PBR Manifest</span>
              <span>{polyManifest.filter((a) => a.imported).length}/7 Ready</span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[8px]">
              {polyManifest.map((item) => (
                <div key={item.assetId} className="flex items-center justify-between bg-[#1c1916] px-1 py-0.5 rounded border border-white/10">
                  <span className="truncate text-[#e8decb]">{item.assetId}</span>
                  <span className={item.imported ? 'text-emerald-400' : 'text-amber-400'}>
                    {item.imported ? 'CC0 OK' : 'Local'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Contact, Vehicle IK & Environment Art Tour Presets (no save mutation) */}
      <div className="border-t border-white/10 pt-2 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] tracking-wider text-[#d9a441]">
          <span className="flex items-center gap-1.5">
            <Car className="w-3 h-3" />
            R6 CONTACT &amp; ART TOUR
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setWeather('clear');
                weatherSystem.setWeatherImmediate('clear');
                setGameClock({ hour: 10.0, paused: true });
              }}
              className="px-1.5 py-0.5 rounded border border-sky-400/50 bg-[#142230] hover:border-sky-300 text-[9px] text-sky-200 cursor-pointer"
              title="Preview crisp daylight (10:00)"
            >
              Day 10h
            </button>
            <button
              type="button"
              onClick={() => {
                setWeather('haze');
                weatherSystem.setWeatherImmediate('haze');
                setGameClock({ hour: 17.65, paused: true });
              }}
              className="px-1.5 py-0.5 rounded border border-amber-400/55 bg-[#2a1d12] hover:border-amber-300 text-[9px] text-amber-200 cursor-pointer"
              title="Preview golden sunset haze (17:40)"
            >
              Gold 17:40
            </button>
            <button
              type="button"
              onClick={() => {
                setWeather('monsoon');
                weatherSystem.setWeatherImmediate('monsoon');
                setGameClock({ hour: 21.0, paused: true });
              }}
              className="px-1.5 py-0.5 rounded border border-teal-400/55 bg-[#12242a] hover:border-teal-300 text-[9px] text-teal-200 cursor-pointer"
              title="Preview wet-road monsoon night reflections & spray (21:00)"
            >
              Wet 21h
            </button>
          </div>
        </div>
        <div className="space-y-1">
          {[
            { id: 'ghanta', label: 'Ghanta Ghar Chauraha', pos: { x: 0.2, y: 0, z: 14.8 }, yaw: -Math.PI * 0.5 },
            { id: 'chowk', label: 'Chowk Traffic & Bump', pos: { x: 18.0, y: 0, z: -4.6 }, yaw: Math.PI },
            { id: 'bazaar', label: 'Bazaar Lane', pos: { x: -8.5, y: 0, z: -2.6 }, yaw: 0 },
            { id: 'alley', label: 'Residential Alley', pos: { x: -17.5, y: 0, z: 16.5 }, yaw: 0 },
            { id: 'market', label: 'Market Avenue', pos: { x: -135, y: 0, z: 376 }, yaw: Math.PI },
            { id: 'ind', label: 'Industrial Yards', pos: { x: 339.5, y: 0, z: -26.5 }, yaw: -Math.PI * 0.4 },
            { id: 'ghat', label: 'Riverfront Ghat', pos: { x: 300, y: 0, z: -512 }, yaw: Math.PI },
          ].map((spot) => (
            <div key={spot.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => teleportPlayer(spot.pos, spot.yaw)}
                className="flex-1 px-2 py-1 rounded border border-[#d9a441]/40 bg-[#211d17] hover:border-[#d9a441] text-[10px] text-left text-[#f2e8d5] truncate cursor-pointer"
              >
                {spot.label}
              </button>
              <button
                type="button"
                onClick={() => {
                  setGameClock({ hour: 10.0, paused: true });
                  teleportPlayer(spot.pos, spot.yaw);
                }}
                className="px-1.5 py-1 rounded border border-sky-400/40 bg-[#142230] hover:border-sky-300 text-[9px] text-sky-200 cursor-pointer"
                title={`${spot.label} at 10:00 Day`}
              >
                Day
              </button>
              <button
                type="button"
                onClick={() => {
                  setGameClock({ hour: 17.65, paused: true });
                  teleportPlayer(spot.pos, spot.yaw);
                }}
                className="px-1.5 py-1 rounded border border-amber-400/45 bg-[#2a1d12] hover:border-amber-300 text-[9px] text-amber-200 cursor-pointer"
                title={`${spot.label} at 17:40 Golden Hour`}
              >
                Gold
              </button>
            </div>
          ))}
        </div>
        {/* Short QA Gameplay Checklist */}
        <div className="rounded border border-white/10 bg-[#171411] p-2 space-y-1 text-[10px]">
          <div className="text-[#b9ab94] tracking-wider text-[9px]">QA R6 CONTACT &amp; ACCESS</div>
          {[
            ['solid', 'Solid collision on vehicles & NPCs'],
            ['hijack', 'F claims ambient traffic safely'],
            ['ik', 'Hands/feet locked on controls + RHD doors'],
            ['landmark', 'Ghanta Ghar plaza & wet-road spray'],
          ].map(([k, text]) => (
            <label key={k} className="flex items-center gap-1.5 text-[#dcd1bd] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(checks[k])}
                onChange={(e) => setChecks((prev) => ({ ...prev, [k]: e.target.checked }))}
                className="accent-[#d9a441]"
              />
              <span className={checks[k] ? 'line-through text-[#8f836f]' : ''}>{text}</span>
            </label>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {VEHICLE_CATEGORIES.map((cat: VehicleCategory) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                const candidate = INITIAL_FLEET_VEHICLES.find((v) => v.category === cat&&!/^extra_(loader|tanker)/.test(v.id));
                if (!candidate) return;
                if(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('fleetRun')){
                  const vehicle=liveWorld.vehicles[candidate.id];
                  const x=640+VEHICLE_CATEGORIES.indexOf(cat)*30;
                  if(vehicle&&teleportPlayer({x,y:0,z:-4.3},-Math.PI/2)){
                    Object.assign(vehicle,{x,y:0,z:-2,yaw:-Math.PI/2,visible:true});
                  }
                  return;
                }
                const yaw = liveWorld.playerYaw;
                const rx = Math.cos(yaw);
                const rz = -Math.sin(yaw);
                const vx = liveWorld.playerPos.x + rx * 4.2;
                const vz = liveWorld.playerPos.z + rz * 4.2;
                const clearance=Math.hypot(VEHICLE_SPECS[cat].width,VEHICLE_SPECS[cat].length)*.5;
                if(isPointInsideBuilding(vx,vz,clearance)){
                  useGameStore.getState().pushToast('Vehicle test needs more room. Move to open ground.', 'info');
                  return;
                }
                if (liveWorld.vehicles[candidate.id]) {
                  liveWorld.vehicles[candidate.id].x = vx;
                  liveWorld.vehicles[candidate.id].y = 0;
                  liveWorld.vehicles[candidate.id].z = vz;
                  liveWorld.vehicles[candidate.id].yaw = yaw;
                }
                const claimed = claimDrivableVehicle({
                  id: candidate.id,
                  source: 'fleet',
                  category: candidate.category,
                  label: candidate.label,
                  color: candidate.color,
                  variant: candidate.variant,
                  x: vx,
                  y: 0,
                  z: vz,
                  yaw,
                  speed: 0,
                  health: VEHICLE_SPECS[cat].maxHealth,
                  fuel: 100,
                  occupied: false,
                  driver: null,
                  distance: 4.2,
                  promptLabel: `Enter ${candidate.label}`,
                });
                if (claimed.status === 'claimed') {
                  useGameStore.getState().setInVehicle(true, candidate.id);
                }
              }}
              className="px-1 py-1 rounded border border-white/15 bg-[#1c1916] hover:border-[#d9a441] text-[9px] text-[#e8decb] capitalize truncate cursor-pointer"
              title={`Mount & test IK for ${VEHICLE_SPECS[cat].displayName}`}
            >
              {cat === 'motorcycle' ? 'bike' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Safe teleports */}
      <div className="border-t border-white/10 pt-2 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] tracking-wider text-[#9e917b]">
          <MapPin className="w-3 h-3 text-[#d9a441]" />
          SAFE TELEPORT
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {insideHome&&[...stations,['exit','Exit',0,3] as const].map(([id,,x,z])=>
            <button key={id} onClick={()=>{liveWorld.pendingPlayerTeleport={pos:{x,y:0,z},yaw:0}}}>Home QA {id}</button>)}
          {DEV_TELEPORT_SPOTS.map((spot) => (
            <button
              key={spot.id}
              type="button"
              onClick={() => teleportPlayer(spot.pos, spot.yaw)}
              className="px-2 py-1.5 rounded border border-white/12 bg-[#1c1916] hover:border-[#d9a441] text-[10px] text-left text-[#e8decb] truncate transition-colors cursor-pointer"
            >
              {spot.label}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="border-t border-white/10 pt-2">
        <button
          type="button"
          onClick={restartMission}
          className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#c8372d] hover:bg-[#b22e25] text-white text-[11px] font-semibold cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Current Mission
        </button>
      </div>
    </div>
  );
}
