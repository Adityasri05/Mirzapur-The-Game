import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { liveWorld } from '../../systems/liveWorld';

/**
 * Optional lightweight FPS & draw-call badge.
 * Polls liveWorld every 500ms so it adds negligible CPU overhead and zero WebGL passes.
 */
export function PerfMonitorOverlay() {
  const show = useGameStore((s) => s.settings.showPerfMonitor);
  const [stats, setStats] = useState({ fps: 0, frameMs: 0, calls: 0, tris: 0 });

  useEffect(() => {
    if (!show || !stats.fps) return;
    const sample = () =>
      setStats({
        fps: liveWorld.fps,
        frameMs: liveWorld.frameMs,
        calls: liveWorld.drawCalls,
        tris: Math.round(liveWorld.triangles / 1000),
      });
    sample();
    const id = window.setInterval(sample, 500);
    return () => window.clearInterval(id);
  }, [show]);

  if (!show) return null;

  return (
    <div className="fixed bottom-4 left-44 z-30 pointer-events-none rounded border border-white/12 bg-[#141210]/85 px-2.5 py-1 font-mono text-[10px] tabular-nums text-[#e6dcc8] flex items-center gap-2.5">
      <span className={stats.fps >= 50 ? 'text-emerald-300' : stats.fps >= 30 ? 'text-[#f2b84b]' : 'text-[#e5887c]'}>
        {stats.fps} FPS
      </span>
      <span className="text-[#b7aa94]">{stats.frameMs.toFixed(1)} ms</span>
      <span className="text-[#9e917b]">{stats.calls} dc · {stats.tris}k tris</span>
    </div>
  );
}
