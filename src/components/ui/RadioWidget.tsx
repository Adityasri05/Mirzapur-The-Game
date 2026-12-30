import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Power, Radio } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { radioEngine, type RadioSnapshot } from '../../systems/radioEngine';
import { liveWorld } from '../../systems/liveWorld';

/**
 * Compact Mirzapur vehicle radio dial mounted above the speedometer while driving.
 * Drives procedural folk music (dholak, tanpura, bansuri/harmonium) and ambient talk tracks.
 */
export function RadioWidget() {
  const phase = useGameStore((s) => s.phase);
  const inVehicle = useGameStore((s) => s.inVehicle);
  const mapOpen = useGameStore((s) => s.mapOpen);
  const muted = useGameStore((s) => s.settings.muted);
  const volume = useGameStore((s) => s.settings.volume);

  const [snap, setSnap] = useState<RadioSnapshot>(() => radioEngine.getSnapshot());
  const barsRef = useRef<Array<HTMLDivElement | null>>([]);
  const lastStateKeyRef = useRef('');

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.08, Math.max(0, (now - lastTime) * 0.001));
      lastTime = now;

      radioEngine.syncContext({
        inVehicle,
        gamePlaying: phase === 'playing' && !mapOpen,
        engineOn: liveWorld.activeEngineOn,
        masterMuted: muted,
        masterVolume: volume,
      });
      radioEngine.step(dt);

      const cur = radioEngine.getSnapshot();

      // Update tiny equalizer bars directly without React re-renders
      for (let i = 0; i < 4; i++) {
        const el = barsRef.current[i];
        if (!el) continue;
        if (!cur.isPlaying || cur.stationId === 'off') {
          el.style.height = '2px';
        } else {
          const wave = Math.abs(Math.sin(now * 0.008 + i * 1.45));
          const pct = Math.max(18, Math.min(100, (0.28 + wave * 0.72) * cur.energyLevel * 115));
          el.style.height = `${pct}%`;
        }
        el.style.backgroundColor = cur.station.accentColor;
      }

      // Refresh React text only when track, station, tuning, or talk line changes
      if (now - lastUiSync > 220) {
        lastUiSync = now;
        const key = `${cur.stationId}|${cur.trackIndex}|${cur.isPlaying}|${cur.tuning}|${cur.talkLine}`;
        if (key !== lastStateKeyRef.current) {
          lastStateKeyRef.current = key;
          setSnap(cur);
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      radioEngine.syncContext({
        inVehicle: false,
        gamePlaying: false,
        engineOn: false,
        masterMuted: true,
        masterVolume: 0,
      });
    };
  }, [inVehicle, phase, mapOpen, muted, volume]);

  if (!inVehicle) return null;

  const isOff = snap.stationId === 'off';
  const lineText = snap.tuning
    ? 'Tuning frequency...'
    : snap.talkLine || snap.track?.title || snap.station.tagline;

  return (
    <div className="pointer-events-auto bg-[#141210]/92 border border-white/15 rounded px-3 py-2 w-[212px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Radio
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: isOff ? '#7f786c' : snap.station.accentColor }}
          />
          <span
            className="font-mono text-[11px] font-semibold tracking-wider truncate"
            style={{ color: isOff ? '#9e917b' : snap.station.accentColor }}
          >
            {snap.station.frequency}
          </span>
          <span className="font-mono text-[10px] text-[#f2e8d5] truncate">
            {snap.station.shortName}
          </span>
        </div>

        {/* Mini equalizer bars */}
        <div className="flex items-end gap-[2px] h-3 w-4 shrink-0" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              ref={(el) => {
                barsRef.current[i] = el;
              }}
              className="w-[3px] rounded-t-sm transition-none"
              style={{ height: '2px', backgroundColor: snap.station.accentColor }}
            />
          ))}
        </div>
      </div>

      {/* Track title or live talk-show transcript */}
      <div className="mt-1 min-h-[26px]">
        <div className="text-[10px] font-medium text-[#e6dac4] truncate">
          {isOff ? 'Radio Off' : snap.track ? snap.track.artistOrHost : snap.station.name}
        </div>
        <div className="text-[10px] text-[#b8aa94] leading-tight line-clamp-2">
          {lineText}
        </div>
      </div>

      {/* Dial controls */}
      <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => {
            radioEngine.cycleStation(-1);
            setSnap(radioEngine.getSnapshot());
          }}
          title="Previous station ([)"
          className="h-6 px-1.5 rounded bg-white/6 hover:bg-white/14 text-[#e3d9c5] cursor-pointer"
          aria-label="Previous radio station"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            radioEngine.togglePower();
            setSnap(radioEngine.getSnapshot());
          }}
          title="Toggle radio power"
          className={`h-6 px-2.5 flex items-center gap-1 rounded text-[9px] font-mono tracking-wider cursor-pointer ${
            isOff
              ? 'bg-white/6 text-[#9e917b] hover:text-[#f2e8d5]'
              : 'bg-[#d9a441]/18 text-[#f5dfb0] border border-[#d9a441]/45'
          }`}
          aria-label={isOff ? 'Turn radio on' : 'Turn radio off'}
        >
          <Power className="w-2.5 h-2.5" />
          {isOff ? 'ON' : 'LIVE'}
        </button>

        <button
          type="button"
          onClick={() => {
            radioEngine.cycleStation(1);
            setSnap(radioEngine.getSnapshot());
          }}
          title="Next station (R or ])"
          className="h-6 px-1.5 rounded bg-white/6 hover:bg-white/14 text-[#e3d9c5] cursor-pointer"
          aria-label="Next radio station"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
