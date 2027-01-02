import {useOverlayFocus} from './components/ui/useOverlayFocus';
import { useEffect, useState } from 'react';
import { GameScene } from './components/scene/GameScene';
import { TitleScreen } from './components/ui/TitleScreen';
import { GameHud } from './components/ui/GameHud';
import { DialoguePanel } from './components/ui/DialoguePanel';
import { MissionBriefing } from './components/ui/MissionBriefing';
import { PauseMenu } from './components/ui/PauseMenu';
import { SettingsPanel } from './components/ui/SettingsPanel';
import { GameErrorBoundary } from './components/ui/GameErrorBoundary';
import { DevTestPanel } from './components/ui/DevTestPanel';
import { PerfMonitorOverlay } from './components/ui/PerfMonitorOverlay';
import { WorldMapOverlay } from './components/ui/WorldMapOverlay';
import { MissionJournal } from './components/ui/MissionJournal';
import { useGameStore } from './store/useGameStore';
import { soundEngine } from './systems/audio';
import { radioEngine } from './systems/radioEngine';
import { isDevToolsEnabled } from './systems/devMode';
import { resetWebGlProbe } from './systems/softwareGl';

export default function App() {
  useOverlayFocus();
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [probeKey, setProbeKey] = useState(0);
  const phase = useGameStore((s) => s.phase);
  const muted = useGameStore((s) => s.settings.muted);
  const volume = useGameStore((s) => s.settings.volume);

  const vehicleLevel=useGameStore(s=>s.settings.vehicleVolume??.8);
  useEffect(()=>soundEngine.setVehicleLevel(vehicleLevel),[vehicleLevel]);

  const handleRetryWebGl = () => {
    resetWebGlProbe();
    setProbeKey((k) => k + 1);
  };

  useEffect(() => {
    soundEngine.setSettings(muted, volume);
  }, [muted, volume]);

  // Safe auto-save on browser refresh or tab hide only during active sessions (never from Title Screen)
  useEffect(() => {
    const flushSave = () => {
      const st = useGameStore.getState();
      if (st.phase !== 'title') {
        st.saveGame(true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      const st = useGameStore.getState();
      if (st.phase === 'playing' && !st.mapOpen && !st.journalOpen && !st.settingsOpen) st.togglePause();
      flushSave();
    };
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Global keyboard shortcuts: F2 dev mode, Esc pause/close, Enter start from Title, M mute toggle
  useEffect(() => {
    const devEnabled = isDevToolsEnabled();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented) return;
      const st = useGameStore.getState();

      if(st.settingsOpen){
        if(e.code==='Escape')st.setSettingsOpen(false);
        return;
      }
      if(e.code==='Enter' && e.target instanceof HTMLButtonElement){
        e.preventDefault();
        e.target.click();
        return;
      }
      if (e.code === 'F2' && devEnabled) {
        e.preventDefault();
        st.toggleDevTools();
        return;
      }

      if (e.code === 'Escape') {
        if (st.journalOpen) {
          st.setJournalOpen(false);
        } else if (st.mapOpen) {
          st.setMapOpen(false);
        } else if (st.phase === 'dialogue') {
          st.closeDialogue();
        } else if (st.settingsOpen) {
          st.setSettingsOpen(false);
        } else if (st.devToolsOpen) {
          st.toggleDevTools();
        } else if (st.phase === 'playing' || st.phase === 'paused') {
          st.togglePause();
        }
        return;
      }

      if (e.code === 'KeyL' && (st.phase === 'playing' || st.phase === 'paused' || st.journalOpen)) {
        e.preventDefault();
        st.toggleJournal();
        return;
      }

      if (e.code === 'KeyM' && (st.phase === 'playing' || st.phase === 'paused')) {
        e.preventDefault();
        st.toggleMap();
        return;
      }

      if (e.code === 'KeyN' && (st.phase === 'playing' || st.phase === 'paused')) {
        st.updateSettings({ muted: !st.settings.muted });
        return;
      }

      if (
        st.phase === 'playing' &&
        !st.mapOpen &&
        !st.journalOpen &&
        st.inVehicle &&
        (e.code === 'KeyR' || e.code === 'BracketRight' || e.code === 'BracketLeft')
      ) {
        e.preventDefault();
        const delta = e.code === 'BracketLeft' ? -1 : 1;
        radioEngine.cycleStation(delta);
        const cur = radioEngine.getCurrentStation();
        st.pushToast(
          cur.id === 'off' ? 'Radio Off' : `${cur.frequency} · ${cur.name}`,
          'info',
        );
        return;
      }

      if (e.code === 'Enter' && st.phase === 'title' && !st.settingsOpen && !webglUnavailable && st.physicsReady) {
        if(e.target instanceof HTMLButtonElement)return;
        e.preventDefault();
        if(st.hasSave)st.continueGame();
        else st.startNewGame();
        return;
      }

      if (e.code === 'Enter' && st.phase === 'briefing') {
        st.setPhase('playing');
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [webglUnavailable]);

  return (
    <GameErrorBoundary>
      <main className="relative w-screen h-screen overflow-hidden bg-[#111214]">
        {/* Isolated live 3D game world */}
        <GameScene
          probeKey={probeKey}
          onWebGlUnavailable={setWebglUnavailable}
        />

        {/* Phase-specific DOM overlays (zero backdrop-blur over WebGL) */}
        {phase === 'title' && (
          <TitleScreen
            webglUnavailable={webglUnavailable}
            onRetryWebGl={handleRetryWebGl}
          />
        )}
        {(phase === 'playing' || phase === 'dialogue') && <GameHud />}
        {phase === 'dialogue' && <DialoguePanel />}
        {(phase === 'briefing' || phase === 'missionComplete' || phase === 'missionFailed') && (
          <MissionBriefing />
        )}
        {phase === 'paused' && <PauseMenu />}
        {phase==='dead'&&<div role="dialog" aria-label="You died" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black/75 text-white backdrop-grayscale">
          <h1 className="text-6xl font-black tracking-widest text-red-500">YOU DIED</h1>
          <p className="my-5">0 HP · Your mission progress is safe.</p>
          <button autoFocus className="rounded bg-amber-400 px-6 py-3 font-bold text-black" onClick={()=>useGameStore.getState().respawnAtHospital()}>Respawn at Jan Seva Hospital</button>
        </div>}
        <MissionJournal />
        <WorldMapOverlay />
        <SettingsPanel />
        {!webglUnavailable && phase==='playing' && <PerfMonitorOverlay />}
        <DevTestPanel />
      </main>
    </GameErrorBoundary>
  );
}
