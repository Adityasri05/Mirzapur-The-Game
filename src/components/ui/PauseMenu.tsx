import { useState } from 'react';
import {
  BookOpen,
  Home,
  Keyboard,
  Map as MapIcon,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Sun,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { CHARACTER_PROFILES } from '../../data/characters';

export function PauseMenu() {
  const [saveResult,setSaveResult]=useState<boolean|null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const money = useGameStore((s) => s.money);
  const unlockedCharacters = useGameStore((s) => s.unlockedCharacters);
  const timeOfDay = useGameStore((s) => s.settings.timeOfDay);
  const togglePause = useGameStore((s) => s.togglePause);
  const saveGame = useGameStore((s) => s.saveGame);
  const restartMission = useGameStore((s) => s.restartMission);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setMapOpen = useGameStore((s) => s.setMapOpen);
  const setJournalOpen = useGameStore((s) => s.setJournalOpen);
  const cycleTimeOfDay = useGameStore((s) => s.cycleTimeOfDay);
  const returnToTitle = useGameStore((s) => s.returnToTitle);

  return (
    <div role="dialog" aria-label="Pause" className="fixed inset-0 z-30 flex items-center justify-center bg-black/58 p-6 overflow-y-auto">
      <div className="w-full max-w-md bg-[#161311]/96 border border-white/15 rounded-md p-6 sm:p-7 space-y-5 my-auto">
        <div className="flex items-end justify-between border-b border-white/10 pb-4">
          <div>
            <div className="text-[11px] font-mono tracking-[0.22em] text-[#d9a441] mb-1">
              PAUSED
            </div>
            <h2 className="font-display text-4xl font-semibold tracking-wide text-[#f2e8d5] leading-none">
              Mirzapur
            </h2>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#afa38e]">Cash</div>
            <div className="font-mono text-base font-semibold tabular-nums text-[#f2e8d5]">
              ₹{money.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={togglePause}
            className="flex items-center gap-3 px-4 py-3 bg-[#c8372d] hover:bg-[#b52f26] text-white font-semibold text-sm rounded transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setJournalOpen(true)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 border border-[#d9a441]/50 bg-[#1f1a15] hover:bg-[#2a231c] text-[#f2e8d5] font-medium text-sm rounded transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#d9a441] shrink-0" />
              Campaign Log
            </button>

            <button
              type="button"
              onClick={() => setMapOpen(true)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 border border-[#5ec2b7]/50 bg-[#181f1e] hover:bg-[#212b29] text-[#f2e8d5] font-medium text-sm rounded transition-colors cursor-pointer"
            >
              <MapIcon className="w-4 h-4 text-[#5ec2b7] shrink-0" />
              World Map
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSaveResult(saveGame(false))}
            className="flex items-center gap-3 px-4 py-2.5 border border-[#d9a441]/50 bg-[#1f1a17] hover:bg-[#2a231e] text-[#f2e8d5] font-medium text-sm rounded transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#d9a441]" />
            <span role="status">{saveResult===null?'Save Game':saveResult?'Saved on this device · Interiors resume outside and special rides at boarding':'Save failed — check browser storage'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={cycleTimeOfDay}
              className="flex items-center justify-between px-3.5 py-2.5 border border-white/12 bg-[#1c1815] hover:bg-[#26211c] text-[#e3d9c5] text-sm rounded transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-[#f2b84b]" />
                Light
              </span>
              <span className="font-mono text-xs text-[#d9a441] capitalize">{timeOfDay}</span>
            </button>

            <button
              type="button"
              onClick={() => setControlsOpen((o) => !o)}
              className={`flex items-center gap-2 px-3.5 py-2.5 border text-sm rounded transition-colors cursor-pointer ${
                controlsOpen
                  ? 'border-[#d9a441]/60 bg-[#262019] text-[#f2e8d5]'
                  : 'border-white/12 bg-[#1c1815] hover:bg-[#26211c] text-[#e3d9c5]'
              }`}
            >
              <Keyboard className="w-4 h-4 text-[#b9ab94]" />
              Controls
            </button>
          </div>

          {controlsOpen && (
            <div className="rounded border border-white/10 bg-[#110f0d] p-3 text-[11px] font-mono text-[#cfc3ae] grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div className="col-span-2 text-[10px] tracking-[0.18em] text-[#d9a441] mb-0.5">
                ON FOOT & VEHICLE
              </div>
              <span>WASD</span><span className="text-[#f2e8d5]">Move / Drive</span>
              <span>Shift</span><span className="text-[#f2e8d5]">Sprint</span>
              <span>Space</span><span className="text-[#f2e8d5]">Jump / Handbrake</span>
              <span>Mouse Drag</span><span className="text-[#f2e8d5]">Look Camera</span>
              <span>E</span><span className="text-[#f2e8d5]">Interact / Talk</span>
              <span>F</span><span className="text-[#f2e8d5]">Enter / Exit Bike</span>
              <span>V</span><span className="text-[#f2e8d5]">1P / 3P Camera</span>
              <span>R / [ / ]</span><span className="text-[#f2e8d5]">Vehicle Radio</span>
              <span>M / L</span><span className="text-[#f2e8d5]">Map / Journal</span>
              <span>Esc</span><span className="text-[#f2e8d5]">Pause / Back</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if(window.confirm('Restart this mission from its first objective? Current objective progress and timers reset. Your vehicles, purchases, cash and choices stay.'))restartMission();
            }}
            className="flex items-center gap-3 px-4 py-2.5 border border-white/12 bg-[#1c1815] hover:bg-[#26211c] text-[#e3d9c5] text-sm rounded transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#b9ab94]" />
            Restart Mission
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 border border-white/12 bg-[#1c1815] hover:bg-[#26211c] text-[#e3d9c5] text-sm rounded transition-colors cursor-pointer"
            >
              <Settings2 className="w-4 h-4 text-[#b9ab94]" />
              Settings
            </button>

            <button
              type="button"
              onClick={returnToTitle}
              className="flex items-center gap-2.5 px-3.5 py-2.5 border border-white/12 bg-[#1c1815] hover:bg-[#26211c] text-[#c7bba5] text-sm rounded transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Main Menu
            </button>
          </div>
        </div>

        <div className="border-t border-white/10 pt-3.5">
          <div className="text-[11px] font-mono tracking-wider text-[#a69a86] mb-1.5">
            UNLOCKED PROFILES ({unlockedCharacters.length}/4)
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#e3d9c5]">
            {unlockedCharacters.map((id) => (
              <span key={id}>{CHARACTER_PROFILES[id].name}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
