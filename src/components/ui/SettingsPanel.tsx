import { X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import type { GraphicsQuality, TimeOfDay } from '../../types/game';
import { getWebGlDiagnostics } from '../../systems/softwareGl';
import {
  BUILD_ID,
  updateRenderSettings,
  useRenderSettings,
  type DynamicScaleFloor,
} from '../../systems/renderSettings';

export function SettingsPanel() {
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const renderFx = useRenderSettings();

  if (!settingsOpen) return null;

  const times: TimeOfDay[] = ['day', 'dusk', 'night'];
  const qualities: GraphicsQuality[] = ['auto', 'performance', 'high'];
  const hw = getWebGlDiagnostics();
  const hwTag = hw.isSoftwareGl ? 'Software GL' : hw.isLowEndGpu ? 'Integrated GPU' : 'Discrete/Standard GPU';

  return (
    <div role="dialog" aria-label="Settings" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4">
      <div className="[&_button[aria-pressed=true]]:underline w-full max-w-md max-h-full overflow-y-auto overscroll-contain bg-[#161311] border border-white/15 rounded-md p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <h2 className="font-display text-3xl tracking-wide text-[#f2e8d5]">Settings</h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="h-8 w-8 flex items-center justify-center rounded border border-white/15 text-[#bfb39d] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Time of Day */}
        <div className="space-y-2">
          <label className="block text-xs font-mono tracking-wider text-[#b9ab94]">
            TIME OF DAY
          </label>
          <div className="grid grid-cols-3 gap-2">
            {times.map((tod) => (
              <button
                key={tod} aria-pressed={settings.timeOfDay===tod}
                type="button"
                onClick={() => updateSettings({ timeOfDay: tod })}
                className={`py-2 px-3 rounded text-xs font-medium capitalize border transition-colors cursor-pointer ${
                  settings.timeOfDay === tod
                    ? 'bg-[#c8372d] border-[#c8372d] text-white'
                    : 'bg-[#1f1b17] border-white/12 text-[#d9ceba] hover:border-white/30'
                }`}
              >
                {tod}
              </button>
            ))}
          </div>
        </div>

        {/* Graphics Quality */}
        <div className="space-y-2">
          <label className="block text-xs font-mono tracking-wider text-[#b9ab94]">
            GRAPHICS PRESET
          </label>
          <div className="grid grid-cols-3 gap-2">
            {qualities.map((q) => (
              <button
                key={q} aria-pressed={settings.graphicsQuality===q}
                type="button"
                onClick={() => updateSettings({ graphicsQuality: q })}
                className={`py-2 px-3 rounded text-xs font-medium capitalize border transition-colors cursor-pointer ${
                  settings.graphicsQuality === q
                    ? 'bg-[#d9a441] border-[#d9a441] text-[#141210]'
                    : 'bg-[#1f1b17] border-white/12 text-[#d9ceba] hover:border-white/30'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Master Volume */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono tracking-wider text-[#b9ab94]">AUDIO VOLUME</span>
            <span className="font-mono text-[#f2e8d5] tabular-nums">
              {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            aria-label="Audio volume" aria-valuetext={Math.round(settings.volume*100)+" percent"} value={settings.volume}
            onChange={(e) =>
              updateSettings({ volume: Number(e.target.value), muted: false })
            }
            className="w-full accent-[#c8372d] cursor-pointer"
          />
          <label className="block text-xs text-[#d9ceba]">
            Engines, tyres and horns · {Math.round((settings.vehicleVolume??.8)*100)}%
            <input type="range" min={0} max={1} step={.05} value={settings.vehicleVolume??.8}
              aria-label="Vehicle volume" aria-valuetext={Math.round((settings.vehicleVolume??.8)*100)+" percent"}
              onChange={e=>updateSettings({vehicleVolume:Number(e.target.value)})}
              className="w-full accent-[#c8372d] cursor-pointer"/>
          </label>
          <label className="flex items-center gap-2.5 text-xs text-[#d9ceba] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.muted}
              onChange={(e) => updateSettings({ muted: e.target.checked })}
              className="accent-[#c8372d]"
            />
            Mute all sound effects
          </label>
        </div>

        {/* Camera Sensitivity */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono tracking-wider text-[#b9ab94]">CAMERA SENSITIVITY</span>
            <span className="font-mono text-[#f2e8d5] tabular-nums">
              {settings.cameraSensitivity.toFixed(1)}×
            </span>
          </div>
          <input
            type="range"
            min={0.4}
            max={2.0}
            step={0.1}
            aria-label="Camera sensitivity" aria-valuetext={settings.cameraSensitivity+" times"} value={settings.cameraSensitivity}
            onChange={(e) => updateSettings({ cameraSensitivity: Number(e.target.value) })}
            className="w-full accent-[#c8372d] cursor-pointer"
          />
          <label className="flex items-center gap-2.5 text-xs text-[#d9ceba] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.invertY}
              onChange={(e) => updateSettings({ invertY: e.target.checked })}
              className="accent-[#c8372d]"
            />
            Invert vertical look axis
          </label>
          <label className="flex items-center gap-2.5 text-xs text-[#d9ceba] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.showPerfMonitor}
              onChange={(e) => updateSettings({ showPerfMonitor: e.target.checked })}
              className="accent-[#c8372d]"
            />
            Show performance monitor (FPS)
          </label>
        </div>

        {/* Runtime Rendering Effects (session-only; zero Save v2 schema changes) */}
        <div className="space-y-2 border-t border-white/10 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono tracking-wider text-[#b9ab94]">RENDER EFFECTS</span>
            <span className="font-mono text-[10px] text-[#8f836f]">Runtime</span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-[#d9ceba]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={renderFx.reflectionsEnabled}
                onChange={(e) => updateRenderSettings({ reflectionsEnabled: e.target.checked })}
                className="accent-[#d9a441]"
              />
              Reflections &amp; Puddles
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={renderFx.volumetricsEnabled}
                onChange={(e) => updateRenderSettings({ volumetricsEnabled: e.target.checked })}
                className="accent-[#d9a441]"
              />
              Volumetric Beams
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={renderFx.ssaoEnabled}
                onChange={(e) => updateRenderSettings({ ssaoEnabled: e.target.checked })}
                className="accent-[#d9a441]"
              />
              Contact AO (High)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={renderFx.motionBlurEnabled}
                onChange={(e) => updateRenderSettings({ motionBlurEnabled: e.target.checked })}
                className="accent-[#d9a441]"
              />
              Speed Motion Blur
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-mono text-[#b9ab94]">MIN RENDER SCALE</span>
            <div className="flex gap-1">
              {([0.75, 0.85, 1.0] as DynamicScaleFloor[]).map((s) => (
                <button
                  key={s} aria-pressed={renderFx.dynamicScaleFloor===s}
                  type="button"
                  onClick={() => updateRenderSettings({ dynamicScaleFloor: s })}
                  className={`px-2 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                    renderFx.dynamicScaleFloor === s
                      ? 'bg-[#d9a441] border-[#d9a441] text-[#141210]'
                      : 'bg-[#1f1b17] border-white/12 text-[#d9ceba]'
                  }`}
                >
                  {Math.round(s * 100)}%
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded border border-white/10 bg-[#120f0d] px-3 py-2.5 text-[11px] font-mono space-y-1">
          <div className="flex items-center justify-between text-[#a99c85]">
            <span>GRAPHICS HARDWARE</span>
            <span className={hw.available ? 'text-[#5ec2b7]' : 'text-[#e5a93c]'}>
              {hw.available ? hw.version.toUpperCase() : 'NO WEBGL'}
            </span>
          </div>
          <div className="text-[#ded3be] truncate" title={hw.renderer}>
            {hw.available ? `${hw.renderer || 'Unknown GPU'} · ${hwTag}` : hw.reason || 'WebGL context unavailable'}
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#9f937f] pt-0.5 border-t border-white/5">
            <span>BUILD</span>
            <span className="text-[#d9a441]">{BUILD_ID}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen(false)}
          className="w-full py-2.5 bg-[#26211c] hover:bg-[#312a24] border border-white/15 text-[#f2e8d5] text-sm font-medium rounded transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
