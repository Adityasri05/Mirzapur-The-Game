import { Play, RotateCcw, Settings2, Volume2, VolumeX } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

import { getWebGlDiagnostics } from '../../systems/softwareGl';
import { BUILD_ID } from '../../systems/renderSettings';

interface TitleScreenProps {
  webglUnavailable?: boolean;
  onRetryWebGl?: () => void;
}

export function TitleScreen({
  webglUnavailable = false,
  onRetryWebGl,
}: TitleScreenProps) {
  const webglDiag = webglUnavailable ? getWebGlDiagnostics() : null;
  const hasSave = useGameStore((s) => s.hasSave);
  const lastSavedAt = useGameStore((s) => s.lastSavedAt);
  const muted = useGameStore((s) => s.settings.muted);
  const physicsReady = useGameStore((s) => s.physicsReady);
  const physicsError = useGameStore((s) => s.physicsError);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const continueGame = useGameStore((s) => s.continueGame);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const savedLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto">
      {/* Measured directional scrim on the left side for crisp contrast over the live 3D town pan */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(14,12,10,0.88) 0%, rgba(14,12,10,0.52) 42%, rgba(14,12,10,0.08) 78%, rgba(14,12,10,0.22) 100%)',
        }}
      />

      {/* Top right minimal audio toggle */}
      <div className="relative z-10 flex justify-end p-6">
        <button
          type="button"
          onClick={() => updateSettings({ muted: !muted })}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto h-10 w-10 flex items-center justify-center rounded border border-white/15 bg-[#161311]/85 text-[#f2e8d5] hover:border-[#d9a441] hover:text-[#d9a441] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Title Lockup & Menu */}
      <div className="relative z-10 shrink-0 px-5 sm:px-14 md:px-20 max-w-xl">
        <div className="text-xs tracking-[0.26em] text-[#d9a441] font-medium mb-3">
          DESKTOP · KEYBOARD AND MOUSE · SEASON 1
        </div>

        {/* Bespoke inline SVG Mirzapur lockup */}
        <svg
          viewBox="0 0 420 92"
          className="w-full max-w-[410px] h-auto mb-3 overflow-visible"
          aria-label="Mirzapur"
        >
          <defs>
            <linearGradient id="mzGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5e6c8" />
              <stop offset="65%" stopColor="#d9a441" />
              <stop offset="100%" stopColor="#9c6a24" />
            </linearGradient>
          </defs>
          <text
            x="0"
            y="68"
            fontFamily="Barlow Condensed, Oswald, sans-serif"
            fontWeight="700"
            fontSize="82"
            letterSpacing="9"
            fill="url(#mzGold)"
          >
            MIRZAPUR
          </text>
          <rect x="2" y="80" width="164" height="3.5" fill="#c8372d" />
          <rect x="172" y="80" width="52" height="3.5" fill="#d9a441" opacity="0.75" />
        </svg>

        <p className="text-sm sm:text-[15px] text-[#ded3be] leading-relaxed mb-8 max-w-md">
          Ride a self-contained fictional Indian town—from the roadside chai tapri and busy bazaar
          to Mirzapur Thana and the iron gates of Tripathi Niwas.
        </p>

        <div className="flex flex-col gap-3 w-full max-w-[270px] pointer-events-auto">
          <button
            type="button"
            disabled={!physicsReady || webglUnavailable}
            onClick={()=>{
              if(!hasSave || window.confirm('Start over? This will replace your saved progress on this device.'))startNewGame();
            }}
            className="flex items-center justify-between px-5 py-3.5 bg-[#c8372d] hover:bg-[#b52f26] disabled:opacity-55 disabled:cursor-not-allowed text-white font-semibold tracking-wider text-sm rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5">
              <Play className="w-4 h-4 fill-current" />
              {webglUnavailable
                ? '3D unavailable'
                : physicsReady
                  ? 'New Game'
                  : 'Loading Physics…'}
            </span>
            {!hasSave && !webglUnavailable && <span className="text-[11px] font-mono opacity-80">Enter</span>}
          </button>

          {hasSave && (
            <button
              type="button"
              disabled={!physicsReady || webglUnavailable}
              onClick={continueGame}
              className="order-first flex items-center justify-between px-5 py-3 border border-[#d9a441]/55 bg-[#1b1714]/90 hover:bg-[#26201b] disabled:opacity-55 disabled:cursor-wait text-[#f2e8d5] font-medium tracking-wide text-sm rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <RotateCcw className="w-4 h-4 text-[#d9a441]" />
                Continue <small className="font-mono">Enter</small>
              </span>
              {savedLabel && (
                <span className="text-[11px] font-mono text-[#b9ab94]">{savedLabel}</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-2.5 px-5 py-3 border border-white/15 bg-[#161311]/85 hover:bg-[#231f1b] text-[#dcd1bd] font-medium text-sm rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Settings2 className="w-4 h-4 text-[#b9ab94]" />
            Settings
          </button>

          {webglUnavailable && (
            <div className="mt-1 rounded border border-[#d9a441]/45 bg-[#1b1612]/95 p-3.5 text-xs text-[#e8dcc6] space-y-2 max-w-[340px]">
              <div className="font-mono text-[10px] tracking-[0.18em] text-[#d9a441]">
                GRAPHICS UNAVAILABLE · NO WEBGL
              </div>
              <p className="leading-relaxed text-[#cfc3ae]">
                This browser window could not start 3D WebGL graphics. Settings and saved progress
                remain intact. Graphics presets cannot enable missing WebGL support.
              </p>
              {webglDiag?.reason && (
                <div className="font-mono text-[10px] text-[#a99c85] bg-[#12100e] border border-white/10 rounded px-2.5 py-1.5 break-words">
                  {webglDiag.reason}
                </div>
              )}
              <div className="text-[11px] text-[#b9ab94] leading-snug">
                Try enabling hardware acceleration, checking chrome://gpu, updating GPU drivers, or
                opening in desktop Chromium/Firefox.
              </div>
              <div className="flex gap-2 pt-0.5">
                {onRetryWebGl && (
                  <button
                    type="button"
                    onClick={onRetryWebGl}
                    className="flex-1 py-1.5 px-2.5 rounded bg-[#c8372d] hover:bg-[#b52f26] text-white font-semibold cursor-pointer"
                  >
                    Retry WebGL Check
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="py-1.5 px-2.5 rounded border border-white/20 bg-[#26201c] hover:bg-[#332b25] text-[#f2e8d5] font-medium cursor-pointer"
                >
                  Reload
                </button>
              </div>
            </div>
          )}

          {!webglUnavailable && !physicsReady && physicsError && (
            <div className="mt-1 rounded border border-[#c8372d]/50 bg-[#1c1312]/95 p-3 text-xs text-[#f2ded9] space-y-2">
              <p className="leading-relaxed">{physicsError}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="flex-1 py-1.5 px-2.5 rounded bg-[#c8372d] hover:bg-[#b52f26] text-white font-semibold cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({ graphicsQuality: 'performance' });
                    window.location.reload();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded border border-white/20 bg-[#26201c] hover:bg-[#332b25] text-[#f2e8d5] font-medium cursor-pointer"
                >
                  Performance Mode
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="relative z-10 px-8 sm:px-14 md:px-20 pb-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#c7bba6]">
        <span className="font-mono tracking-wide">
          WASD Move · Shift Sprint · E Interact · F Enter/Exit vehicle · Space Jump/Brake · V Camera · M Map · Esc Pause
        </span>
        <span className="text-[#9f937f] font-mono">
          Original fictional open-world game · Build {BUILD_ID}
        </span>
      </div>
    </div>
  );
}
