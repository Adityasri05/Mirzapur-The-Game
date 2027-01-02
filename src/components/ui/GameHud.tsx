import {npcSimEngine} from '../../systems/npcAi';
import {playVoiceLine,stopVoiceLine} from '../../systems/voiceHook';
import {mappedRoads,drawRoute} from '../../world/streetRoute';
import {drawPlaces} from './placePins';
import { useEffect, useRef } from 'react';
import {
  BookOpen,
  Camera,
  Heart,
  Map as MapIcon,
  Moon,
  Pause,
  Star,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { MISSIONS } from '../../data/missions';
import { BUILDING_COLLIDERS } from '../../data/worldLayout';
import { INTERIORS } from '../../data/interiors';
import { WATER_BODIES } from '../../world/roadNetwork';
import { NPC_ROSTER } from '../../data/characters';
import { VEHICLE_SPECS } from '../../data/vehicles';
import { WEAPON_ORDER, WEAPON_SPECS } from '../../data/weapons';
import { liveWorld } from '../../systems/liveWorld';
import { DISTRICT_MAP, getDistrictAt } from '../../world/worldConfig';
import { RadioWidget } from './RadioWidget';

/**
 * Circular live radar minimap drawn directly onto a 2D canvas from liveWorld
 * so player/bike/NPC tracking never triggers React re-renders.
 */
function RadarMinimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (now - lastDraw < 50) return; // crisp ~20fps radar refresh
      lastDraw = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = w * 0.5 - 3;
      const scale = 1.95; // px per world meter

      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // Base earthy town map surface
      ctx.fillStyle = '#1b1815';
      ctx.fillRect(0, 0, w, h);

      const px = liveWorld.playerPos.x;
      const pz = liveWorld.playerPos.z;
      const yaw = liveWorld.playerYaw;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      // Transform a world point into heading-aligned canvas space (player forward = UP)
      const toRotatedScreen = (wx: number, wz: number) => {
        const dx = (wx - px) * scale;
        const dy = (wz - pz) * scale;
        return {
          x: cx + dx * cosY - dy * sinY,
          y: cy + dx * sinY + dy * cosY,
        };
      };

      // Rotate world geometry layer so player's heading always faces straight UP
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(yaw);

      const toRel = (wx: number, wz: number) => ({
        x: (wx - px) * scale,
        y: (wz - pz) * scale,
      });

      // Water bodies (Ganga River & village ponds)
      ctx.fillStyle = '#254f5e';
      for (const wb of WATER_BODIES) {
        const tl = toRel(wb.x - wb.width * 0.5, wb.z - wb.depth * 0.5);
        ctx.fillRect(tl.x, tl.y, wb.width * scale, wb.depth * scale);
      }

      // Full interconnected Purvanchal road network
      ctx.fillStyle = '#3a3733';
      for (const r of mappedRoads) {
        ctx.fillStyle=r.tier==='highway'?'#56534e':r.tier==='lane'?'#343130':'#464340';
        if (r.orientation === 'ew') {
          const tl = toRel(r.from, r.coord - r.width * 0.5);
          ctx.fillRect(tl.x, tl.y, (r.to - r.from) * scale, r.width * scale);
        } else {
          const tl = toRel(r.coord - r.width * 0.5, r.from);
          ctx.fillRect(tl.x, tl.y, r.width * scale, (r.to - r.from) * scale);
        }
      }

      // Subtle dashed road center
      ctx.strokeStyle = 'rgba(217,164,65,0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      const ml = toRel(-560, 0);
      ctx.beginPath();
      ctx.moveTo(ml.x, ml.y);
      ctx.lineTo(ml.x + 1120 * scale, ml.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Building footprints
      for (const b of BUILDING_COLLIDERS) {
        const tl = toRel(b.x - b.width * 0.5, b.z - b.depth * 0.5);
        ctx.fillStyle =
          b.kind === 'mansion'
            ? '#6d3c32'
            : b.kind === 'police'
              ? '#344c6b'
              : b.kind === 'tea_stall'
                ? '#7a5a2d'
                : '#453e37';
        ctx.fillRect(tl.x, tl.y, b.width * scale, b.depth * scale);
      }

      // Landmark tiny markers
      const drawDot = (wx: number, wz: number, color: string, r: number) => {
        const s = toRel(wx, wz);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
      };

      // NPCs (color-coded by role & alert state, hidden when indoor/culled)
      for (const npc of NPC_ROSTER) {
        const live = liveWorld.npcs[npc.id];
        if (live && !live.visible) continue;
        const nx = live ? live.x : npc.position.x;
        const nz = live ? live.z : npc.position.z;
        const color =
          live?.surrendered
            ? '#fbbf24'
            : live?.hostile
              ? '#ff3b30'
              : live?.behavior === 'alert'
                ? '#ef4444'
                : live?.behavior === 'flee'
                  ? '#f59e0b'
                  : npc.isPolicePatrol
                    ? '#60a5fa'
                    : npc.interactable && npc.roleCategory === 'story'
                      ? '#f2b84b'
                      : npc.interactable
                        ? '#e8dcc4'
                        : '#7f786c';
        const r = npc.roleCategory === 'story' || live?.hostile ? 3.2 : npc.isPolicePatrol ? 2.8 : 2.1;
        drawDot(nx, nz, color, r);
      }

      // Active police roadblocks
      ctx.fillStyle = '#f97316';
      for (let i = 0; i < liveWorld.roadblocks.length; i++) {
        const rb = liveWorld.roadblocks[i];
        if (!rb.active) continue;
        const rp = toRel(rb.x, rb.z);
        ctx.fillRect(rp.x - 4, rp.y - 2, 8, 4);
      }

      // Active police pursuit jeeps (pulsing blue/red)
      const sirenFlash = Math.floor(now * 0.008) % 2 === 0;
      for (let i = 0; i < liveWorld.policeUnits.length; i++) {
        const pu = liveWorld.policeUnits[i];
        if (!pu.active) continue;
        drawDot(pu.x, pu.z, sirenFlash ? '#3b82f6' : '#ef4444', 3.6);
      }

      // Moving road traffic vehicles
      for (let i = 0; i < liveWorld.trafficPositions.length; i++) {
        const tv = liveWorld.trafficPositions[i];
        drawDot(tv.x, tv.z, tv.stopped ? '#f59e0b' : '#5ec2b7', 2.4);
      }

      // Parked fleet vehicles across districts
      for (const vid in liveWorld.vehicles) {
        const fv = liveWorld.vehicles[vid];
        if (!fv.visible || vid === 'hero_motorcycle') continue;
        drawDot(fv.x, fv.z, '#b8aa94', 2.3);
      }

      // Hero motorcycle / active driven vehicle marker
      const bikePt = toRel(liveWorld.bikePos.x, liveWorld.bikePos.z);
      ctx.save();
      ctx.translate(bikePt.x, bikePt.y);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = '#d9483b';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();

      ctx.restore(); // end rotated world geometry layer

      if(liveWorld.customWaypoint)drawRoute(ctx,liveWorld.playerPos,liveWorld.customWaypoint,toRotatedScreen);
      drawPlaces(ctx,toRotatedScreen,scale,true);

      // Custom player-placed local waypoint diamond (clamped to radar edge if off-range)
      if (liveWorld.customWaypoint) {
        const raw = toRotatedScreen(liveWorld.customWaypoint.x, liveWorld.customWaypoint.z);
        const dx = raw.x - cx;
        const dy = raw.y - cy;
        const dist = Math.hypot(dx, dy);
        const maxR = radius - 10;
        const tx = dist > maxR ? cx + (dx / dist) * maxR : raw.x;
        const ty = dist > maxR ? cy + (dy / dist) * maxR : raw.y;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0e1318';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
        ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
        ctx.restore();
      }

      // Active objective beacon (clamped to radar edge if off-range)
      if (liveWorld.activeMarkerPos) {
        const raw = toRotatedScreen(liveWorld.activeMarkerPos.x, liveWorld.activeMarkerPos.z);
        const dx = raw.x - cx;
        const dy = raw.y - cy;
        const dist = Math.hypot(dx, dy);
        const maxR = radius - 10;
        const tx = dist > maxR ? cx + (dx / dist) * maxR : raw.x;
        const ty = dist > maxR ? cy + (dy / dist) * maxR : raw.y;
        ctx.fillStyle = '#f2b84b';
        ctx.strokeStyle = '#181410';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Faint radar range ring for distance judgment
      ctx.strokeStyle = 'rgba(217,164,65,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
      ctx.stroke();

      // Forward-aligned player directional view cone + arrow (always points UP)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(217,164,65,0.14)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14, -32);
      ctx.lineTo(14, -32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5f0e6';
      ctx.strokeStyle = '#11100e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(4.5, 5.5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Clean outer radar ring + orbiting cardinal compass markers aligned with player heading
      ctx.strokeStyle = 'rgba(217,164,65,0.58)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      const rimR = radius - 9;
      const cardinals: Array<{ label: string; angle: number; isNorth: boolean }> = [
        { label: 'N', angle: yaw, isNorth: true },
        { label: 'E', angle: yaw + Math.PI * 0.5, isNorth: false },
        { label: 'S', angle: yaw + Math.PI, isNorth: false },
        { label: 'W', angle: yaw - Math.PI * 0.5, isNorth: false },
      ];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const c of cardinals) {
        const lx = cx + Math.sin(c.angle) * rimR;
        const ly = cy - Math.cos(c.angle) * rimR;
        if (c.isNorth) {
          ctx.fillStyle = '#181410';
          ctx.beginPath();
          ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#d9a441';
          ctx.font = 'bold 9px "JetBrains Mono", monospace';
        } else {
          ctx.fillStyle = 'rgba(232,220,198,0.62)';
          ctx.font = 'bold 7px "JetBrains Mono", monospace';
        }
        ctx.fillText(c.label, lx, ly + 0.5);
      }
      ctx.textBaseline = 'alphabetic';
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={156}
      height={156}
      className="w-[144px] h-[144px] rounded-full shadow-lg"
    />
  );
}

/**
 * Isolated speedometer & distance tracker polling liveWorld cleanly.
 */
function SpeedometerWidget() {
  const speedRef = useRef<HTMLSpanElement>(null);
  const gearRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const hpBarRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - last < 50) return;
      last = now;
      const spec = VEHICLE_SPECS[liveWorld.activeVehicleCategory] ?? VEHICLE_SPECS.motorcycle;
      const maxKmh = Math.max(40, spec.physics.maxForwardSpeed * 3.6);
      if (speedRef.current) {
        speedRef.current.textContent = String(liveWorld.bikeSpeedKmh);
      }
      if (gearRef.current) {
        gearRef.current.textContent = liveWorld.bikeGear;
      }
      if (barRef.current) {
        const pct = Math.min(100, (liveWorld.bikeSpeedKmh / maxKmh) * 100);
        barRef.current.style.width = `${pct}%`;
      }
      if (hpBarRef.current) {
        const hpPct = Math.max(
          0,
          Math.min(100, (liveWorld.activeVehicleHealth / Math.max(1, liveWorld.activeVehicleMaxHealth)) * 100),
        );
        hpBarRef.current.style.width = `${hpPct}%`;
        hpBarRef.current.style.backgroundColor =
          hpPct < 30 ? '#ef4444' : hpPct < 60 ? '#f59e0b' : '#22c55e';
      }
      if (nameRef.current) {
        nameRef.current.textContent = spec.displayName.toUpperCase();
      }
      if (engineRef.current) {
        engineRef.current.textContent = liveWorld.activeEngineOn ? 'ENG' : 'OFF';
        engineRef.current.className = liveWorld.activeEngineOn
          ? 'text-[9px] font-mono text-emerald-400'
          : 'text-[9px] font-mono text-[#ef4444]';
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="bg-[#141210]/88 border border-white/15 rounded px-4 py-2.5 min-w-[172px]">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span
          ref={nameRef}
          className="text-[9px] font-mono tracking-wider text-[#b7aa94] truncate max-w-[115px]"
        >
          MOTORCYCLE
        </span>
        <span ref={engineRef} className="text-[9px] font-mono text-emerald-400">
          ENG
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <span
            ref={speedRef}
            className="font-mono text-3xl font-semibold tabular-nums text-[#f2e8d5]"
          >
            0
          </span>
          <span className="ml-1.5 text-[11px] font-mono text-[#b7aa94]">KM/H</span>
        </div>
        <span
          ref={gearRef}
          className="font-mono text-sm font-semibold text-[#d9a441] border border-[#d9a441]/40 px-1.5 py-0.5 rounded"
        >
          N
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full bg-white/10 rounded overflow-hidden">
        <div
          ref={barRef}
          className="h-full bg-[#c8372d] transition-none"
          style={{ width: '0%' }}
        />
      </div>
      <div className="mt-1.5 h-1 w-full bg-white/10 rounded overflow-hidden" title="Vehicle Integrity">
        <div
          ref={hpBarRef}
          className="h-full bg-[#22c55e] transition-none"
          style={{ width: '100%' }}
        />
      </div>
    </div>
  );
}

/**
 * Compact on-foot weapon, ammo, condition, stamina & combat state widget (Milestone 4).
 */
function WeaponCombatWidget() {
  const nameRef = useRef<HTMLSpanElement>(null);
  const ammoRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const condBarRef = useRef<HTMLDivElement>(null);
  const stamBarRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - last < 80) return;
      last = now;
      const cs = liveWorld.combatStats;
      const spec = WEAPON_SPECS[cs.equippedWeaponId] ?? WEAPON_SPECS.fists;
      if (nameRef.current) nameRef.current.textContent = spec.shortName;
      if (ammoRef.current) {
        ammoRef.current.textContent =
          spec.category === 'firearm' ? `${cs.ammoInMag} / ${cs.reserveAmmo}` : 'MELEE';
      }
      if (statusRef.current) {
        statusRef.current.textContent = cs.reloading
          ? 'RELOAD'
          : cs.dodging
            ? 'DODGE'
            : cs.blocking
              ? 'BLOCK'
              : `${cs.condition}%`;
        statusRef.current.className = cs.reloading
          ? 'text-[9px] font-mono text-[#f59e0b]'
          : cs.blocking || cs.dodging
            ? 'text-[9px] font-mono text-[#5ec2b7]'
            : 'text-[9px] font-mono text-[#9e917b]';
      }
      if (condBarRef.current) {
        condBarRef.current.style.width = `${Math.max(0, Math.min(100, cs.condition))}%`;
        condBarRef.current.style.backgroundColor =
          cs.condition < 30 ? '#ef4444' : cs.condition < 60 ? '#f59e0b' : '#d9a441';
      }
      if (stamBarRef.current) {
        stamBarRef.current.style.width = `${Math.max(0, Math.min(100, cs.stamina))}%`;
      }
      for (let i = 0; i < WEAPON_ORDER.length; i++) {
        const el = slotRefs.current[i];
        if (!el) continue;
        el.className =
          WEAPON_ORDER[i] === cs.equippedWeaponId
            ? 'w-3.5 h-3.5 flex items-center justify-center rounded text-[9px] font-mono bg-[#d9a441] text-[#141210] font-bold'
            : 'w-3.5 h-3.5 flex items-center justify-center rounded text-[9px] font-mono bg-white/10 text-[#9e917b]';
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="bg-[#141210]/88 border border-white/15 rounded px-3.5 py-2 min-w-[164px]">
      <div className="flex items-center justify-between gap-2">
        <span ref={nameRef} className="text-[11px] font-mono font-semibold text-[#f2e8d5] tracking-wider">
          FISTS
        </span>
        <span ref={statusRef} className="text-[9px] font-mono text-[#9e917b]">
          100%
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between">
        <span ref={ammoRef} className="font-mono text-sm font-semibold tabular-nums text-[#d9a441]">
          MELEE
        </span>
        <div className="flex items-center gap-0.5">
          {WEAPON_ORDER.map((id, i) => (
            <span
              key={id}
              ref={(el) => {
                slotRefs.current[i] = el;
              }}
              className="w-3.5 h-3.5 flex items-center justify-center rounded text-[9px] font-mono bg-white/10 text-[#9e917b]"
            >
              {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-1.5 h-1 w-full bg-white/10 rounded overflow-hidden" title="Weapon Condition">
        <div ref={condBarRef} className="h-full bg-[#d9a441]" style={{ width: '100%' }} />
      </div>
      <div className="mt-1 h-1 w-full bg-white/10 rounded overflow-hidden" title="Stamina">
        <div ref={stamBarRef} className="h-full bg-[#5ec2b7]" style={{ width: '100%' }} />
      </div>
    </div>
  );
}

/**
 * Dynamic police pursuit & gang reputation status pill under the wanted stars.
 */
function PoliceReputationStrip() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const arrestBarRef = useRef<HTMLDivElement>(null);
  const repRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - last < 140) return;
      last = now;
      const ps = liveWorld.policeStats;
      const active = ps.wantedLevel > 0 || ps.phase === 'investigating' || ps.districtHostility > 15 || ps.tripathiRep !== 0 || ps.shuklaRep !== 0;
      if (!wrapRef.current) return;
      wrapRef.current.style.display = active ? 'flex' : 'none';
      if (labelRef.current) {
        if (ps.phase === 'searching') {
          labelRef.current.textContent = `SEARCHING · ${Math.ceil(ps.searchTimerSec)}s`;
          labelRef.current.className = 'text-[10px] font-mono tracking-wider text-[#f59e0b]';
        } else if (ps.phase === 'roadblock') {
          labelRef.current.textContent = `ROADBLOCK · ${ps.activePursuitVehicles} UNIT`;
          labelRef.current.className = 'text-[10px] font-mono tracking-wider text-[#ef4444]';
        } else if (ps.phase === 'pursuing') {
          labelRef.current.textContent = 'POLICE PURSUIT';
          labelRef.current.className = 'text-[10px] font-mono tracking-wider text-[#ef4444]';
        } else if (ps.phase === 'investigating') {
          labelRef.current.textContent = `INVESTIGATING · ${ps.suspicion}%`;
          labelRef.current.className = 'text-[10px] font-mono tracking-wider text-[#f2b84b]';
        } else {
          labelRef.current.textContent = `HOSTILITY ${ps.districtHostility}%`;
          labelRef.current.className = 'text-[10px] font-mono tracking-wider text-[#b7aa94]';
        }
      }
      if (arrestBarRef.current) {
        arrestBarRef.current.style.width = `${Math.round(ps.arrestProgress * 100)}%`;
      }
      if (repRef.current) {
        const showRep = ps.tripathiRep !== 0 || ps.shuklaRep !== 0;
        repRef.current.style.display = showRep ? 'block' : 'none';
        if (showRep) {
          repRef.current.textContent = `TRP ${ps.tripathiRep > 0 ? '+' : ''}${ps.tripathiRep} · SHK ${ps.shuklaRep > 0 ? '+' : ''}${ps.shuklaRep}`;
        }
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      ref={wrapRef}
      style={{ display: 'none' }}
      className="flex-col items-end gap-1 bg-[#141210]/88 border border-white/12 rounded px-3 py-1.5"
    >
      <span ref={labelRef} className="text-[10px] font-mono tracking-wider text-[#f59e0b]" />
      <span ref={repRef} className="text-[9px] font-mono text-[#b7aa94]" style={{ display: 'none' }} />
      <div className="w-full h-1 bg-white/10 rounded overflow-hidden">
        <div ref={arrestBarRef} className="h-full bg-[#ef4444]" style={{ width: '0%' }} />
      </div>
    </div>
  );
}

function ObjectiveDistance() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - last < 140) return;
      last = now;
      if (!ref.current) return;
      if (!liveWorld.activeMarkerPos) {
        ref.current.textContent = '';
        return;
      }
      const d = Math.round(
        Math.hypot(
          liveWorld.playerPos.x - liveWorld.activeMarkerPos.x,
          liveWorld.playerPos.z - liveWorld.activeMarkerPos.z,
        ),
      );
      ref.current.textContent = `${d}m`;
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);
  return <span ref={ref} className="font-mono text-xs tabular-nums text-[#d9a441]" />;
}

/**
 * Lightweight ambient subtitle banner driven directly from liveWorld (zero React churn).
 */
function AmbientSubtitleStrip() {
  const spoken=useRef<typeof liveWorld.ambientSubtitle>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const speakerRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - last < 160) return;
      last = now;
      const box = boxRef.current;
      if (!box) return;
      const sub = liveWorld.ambientSubtitle;
      const {settings,phase}=useGameStore.getState();
      if(liveWorld.talkingNpcId) spoken.current=null; // Mission dialogue owns the voice.
      else if(!sub || settings.muted || phase!=='playing' || document.hidden){
        if(spoken.current)stopVoiceLine();
        spoken.current=null;
      }else if(spoken.current!==sub){
        const actor=npcSimEngine.byId.get(sub.npcId);
        spoken.current=sub;
        if(actor?.visible && actor.distSqToPlayer<18**2){
          playVoiceLine({speaker:sub.speaker,text:sub.text,voiceLineId:'street_'+sub.npcId,
            gender:actor.def.appearance?.gender,language:/[\u0900-\u097F]/.test(sub.text)?'hi-IN':'en-IN',
            volume:settings.volume*(1-Math.sqrt(actor.distSqToPlayer)/18)**2});
        }
      }
      if (!sub || liveWorld.talkingNpcId) {
        box.style.opacity = '0';
        return;
      }
      if (speakerRef.current) speakerRef.current.textContent = sub.speaker;
      if (textRef.current) textRef.current.textContent = `“${sub.text}”`;
      box.style.opacity = '1';
    };
    const skip=(e:KeyboardEvent)=>{
      if(e.code==='KeyX' && !liveWorld.talkingNpcId && liveWorld.ambientSubtitle){
        liveWorld.ambientSubtitle=null;
        stopVoiceLine();
        spoken.current=null;
      }
    };
    window.addEventListener('keydown',skip);
    rafId = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('keydown',skip);
      if(spoken.current && !liveWorld.talkingNpcId)stopVoiceLine();
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={boxRef}
      style={{ opacity: 0 }}
      className="transition-opacity duration-200 max-w-lg bg-[#141210]/90 border border-white/15 rounded px-3.5 py-2 text-center"
    >
      <span ref={speakerRef} className="text-[11px] font-mono uppercase tracking-wider text-[#d9a441] mr-2" />
      <span ref={textRef} className="text-xs text-[#efe5d1]" /><kbd className="ml-3 text-xs">X Skip</kbd>
    </div>
  );
}

function DistrictBadge() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const update = () => {
      if (!ref.current) return;
      const did = getDistrictAt(liveWorld.playerPos.x, liveWorld.playerPos.z);
      ref.current.textContent = (DISTRICT_MAP[did]?.shortLabel ?? 'Mirzapur').toUpperCase();
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="self-start bg-[#141210]/82 border border-white/10 rounded px-2.5 py-1 text-[10px] font-mono tracking-[0.18em] text-[#d9a441]">
      <span ref={ref}>MAIN CHOWK</span>
    </div>
  );
}

export function GameHud() {
  const health = useGameStore((s) => s.health);
  const maxHealth = useGameStore((s) => s.maxHealth);
  const money = useGameStore((s) => s.money);
  const wantedLevel = useGameStore((s) => s.wantedLevel);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const inVehicle = useGameStore((s) => s.inVehicle);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const missionStepId = useGameStore((s) => s.missionStepId);
  const stepProgress = useGameStore((s) => s.stepProgress);
  const stepTimerSec = useGameStore((s) => s.stepTimerSec);
  const interactionTarget = useGameStore((s) => s.interactionTarget);
  const settings = useGameStore((s) => s.settings);
  const toasts = useGameStore((s) => s.toasts);
  const activeInteriorId = useGameStore((s) => s.activeInteriorId);
  const activeRoomLabel = useGameStore((s) => s.activeRoomLabel);
  const interiorTransitioning = useGameStore((s) => s.interiorTransitioning);
  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);
  const toggleMap = useGameStore((s) => s.toggleMap);
  const toggleJournal = useGameStore((s) => s.toggleJournal);
  const togglePause = useGameStore((s) => s.togglePause);
  const cycleTimeOfDay = useGameStore((s) => s.cycleTimeOfDay);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const mission = MISSIONS[activeMissionId];
  const step = mission?.steps.find((s) => s.id === missionStepId);
  const healthPct = Math.max(0, Math.min(100, (health / maxHealth) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
      {/* Smooth enter/exit interior fade curtain */}
      <div
        className={`fixed inset-0 bg-black pointer-events-none transition-opacity duration-200 z-40 ${
          interiorTransitioning ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {/* Top Perimeter Bar: Mission Left | Stats & Quick Toggles Right */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          {activeInteriorId && (
            <div className="bg-[#141210]/90 border border-[#d9a441]/50 rounded px-3 py-1.5 text-[11px] font-mono text-[#f2e8d5]">
              <span className="text-[#d9a441]">{INTERIORS[activeInteriorId].name.toUpperCase()}</span>
              {activeRoomLabel && <span className="text-[#b8aa94]"> · {activeRoomLabel}</span>}
            </div>
          )}
        {/* Active Mission Objective */}
        {step && (
          <div className="max-w-[300px] bg-[#141210]/86 border border-white/12 rounded px-4 py-3">
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="text-[11px] font-medium tracking-[0.14em] text-[#d9a441]">
                {step.title.toUpperCase()}
              </span>
              <ObjectiveDistance />
            </div>
            <p className="text-xs text-[#e3d9c5] leading-relaxed">{step.objective}</p>
            {(typeof step.timeLimitSec === 'number' && step.timeLimitSec > 0) ||
            (typeof step.targetCount === 'number' && step.targetCount > 1) ||
            (typeof step.durationSec === 'number' && step.durationSec > 0) ? (
              <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center gap-3 text-[10px] font-mono">
                {typeof step.targetCount === 'number' && step.targetCount > 1 && (
                  <span className="text-[#5ec2b7]">
                    PROGRESS {Math.floor(stepProgress)}/{step.targetCount}
                  </span>
                )}
                {typeof step.durationSec === 'number' && step.durationSec > 0 && (
                  <span className="text-[#5ec2b7]">
                    HOLD {Math.min(step.durationSec, Math.floor(stepProgress))}/{step.durationSec}s
                  </span>
                )}
                {typeof step.timeLimitSec === 'number' && step.timeLimitSec > 0 && (
                  <span className={stepTimerSec <= 15 ? 'text-[#e05347]' : 'text-[#f2b84b]'}>
                    TIME {Math.ceil(stepTimerSec > 0 ? stepTimerSec : step.timeLimitSec)}s
                  </span>
                )}
              </div>
            ) : null}
          </div>
        )}
        {!activeInteriorId && <DistrictBadge />}
        </div>

        {/* Right Cluster: Money, Wanted Stars, Quick Controls */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-3 bg-[#141210]/86 border border-white/12 rounded px-3.5 py-2">
            {/* Wanted Stars */}
            <div className="flex items-center gap-0.5" aria-label={`Wanted level ${wantedLevel} of 5`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i <= wantedLevel
                      ? 'text-[#c8372d] fill-[#c8372d]'
                      : 'text-white/20'
                  }`}
                />
              ))}
            </div>
            <span className="h-4 w-px bg-white/15" aria-hidden="true" />
            <span className="font-mono text-sm font-semibold tabular-nums text-[#f2e8d5]">
              ₹{money.toLocaleString('en-IN')}
            </span>
          </div>

          <PoliceReputationStrip />

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={toggleJournal}
              title="Open Mission Journal (L)"
              className="h-8 px-2.5 flex items-center gap-1.5 rounded border border-white/12 bg-[#141210]/86 text-[11px] font-mono text-[#e3d9c5] hover:border-[#d9a441] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#d9a441]" />
              LOG
            </button>
            <button
              type="button"
              onClick={toggleMap}
              title="Open World Map (M)"
              className="h-8 px-2.5 flex items-center gap-1.5 rounded border border-white/12 bg-[#141210]/86 text-[11px] font-mono text-[#e3d9c5] hover:border-[#d9a441] transition-colors cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5 text-[#5ec2b7]" />
              MAP
            </button>
            <button
              type="button"
              onClick={toggleCameraMode}
              title="Switch camera (V)"
              className="h-8 px-2.5 flex items-center gap-1.5 rounded border border-white/12 bg-[#141210]/86 text-[11px] font-mono text-[#e3d9c5] hover:border-[#d9a441] transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#d9a441]" />
              {cameraMode === 'first-person' ? '1P' : '3P'}
            </button>
            <button
              type="button"
              onClick={cycleTimeOfDay}
              title="Cycle time of day"
              className="h-8 w-8 flex items-center justify-center rounded border border-white/12 bg-[#141210]/86 text-[#e3d9c5] hover:border-[#d9a441] transition-colors cursor-pointer"
            >
              {settings.timeOfDay === 'day' ? (
                <Sun className="w-3.5 h-3.5 text-[#f2b84b]" />
              ) : settings.timeOfDay === 'dusk' ? (
                <Sunset className="w-3.5 h-3.5 text-[#e67e22]" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#93c5fd]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ muted: !settings.muted })}
              title={settings.muted ? 'Unmute audio (N)' : 'Mute audio (N)'}
              className="h-8 w-8 flex items-center justify-center rounded border border-white/12 bg-[#141210]/86 text-[#e3d9c5] hover:border-[#d9a441] transition-colors cursor-pointer"
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#c8372d]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#e3d9c5]" />
              )}
            </button>
            <button
              type="button"
              onClick={togglePause}
              title="Pause menu (Esc)"
              aria-label="Pause menu"
              className="h-8 w-8 flex items-center justify-center rounded border border-white/12 bg-[#141210]/86 text-[#e3d9c5] hover:border-[#d9a441] transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 text-[#d9a441]" />
            </button>
          </div>
        </div>
      </div>

      {/* Transient Toasts */}
      {toasts.length > 0 && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-1.5 rounded border text-xs font-medium bg-[#141210]/92 ${
                t.tone === 'danger'
                  ? 'border-[#c8372d]/70 text-[#ffcbc6]'
                  : t.tone === 'gold'
                    ? 'border-[#d9a441]/70 text-[#f5dfb0]'
                    : t.tone === 'success'
                      ? 'border-emerald-500/50 text-emerald-200'
                      : 'border-white/15 text-[#f2e8d5]'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Perimeter Bar: Minimap & Health Left | Prompt Center | Speedometer Right */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={toggleMap}
            title="Click to open World Map (M)"
            className="pointer-events-auto rounded-full focus:outline-none hover:ring-2 hover:ring-[#5ec2b7]/70 transition cursor-pointer"
            aria-label="Open World Map"
          >
            <RadarMinimap />
          </button>
          <div className="flex items-center gap-2 bg-[#141210]/86 border border-white/12 rounded px-3 py-1.5 w-[144px]">
            <Heart className="w-3.5 h-3.5 text-[#c8372d] fill-[#c8372d] shrink-0" />
            <div className="h-2 flex-1 bg-white/10 rounded overflow-hidden">
              <div
                className="h-full bg-[#c8372d]"
                style={{ width: `${healthPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#e3d9c5]">
              {Math.round(health)}
            </span>
          </div>
        </div>

        {/* Center contextual interaction prompt, ambient subtitles, OR quiet key hint */}
        <div className="flex flex-col items-center gap-2 mb-1">
          <AmbientSubtitleStrip />
          {interactionTarget && !inVehicle && (
            <div className="flex items-center gap-2.5 bg-[#141210]/92 border border-[#d9a441]/70 rounded px-4 py-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#d9a441] text-[#141210]">
                {interactionTarget.keyHint}
              </span>
              <span className="text-sm font-medium text-[#f2e8d5]">
                {interactionTarget.label}
              </span>
            </div>
          )}
          <div className="hidden md:block text-[11px] font-mono text-[#d8ccb8]/80 bg-[#141210]/70 px-3 py-1 rounded">
            {inVehicle
              ? 'W/S Drive · A/D Steer · Space Brake · G Engine · H Horn · R/[ ] Radio · L Log · M Map · F Exit'
              : 'WASD Move · Shift Sprint · J Attack · K Block · C Dodge · R Reload · L Log · M Map · E Talk · F Veh'}
          </div>
        </div>

        {/* Right corner: Radio + Speedometer when driving, Weapon/Combat HUD when on foot */}
        <div className="min-w-[164px] flex flex-col items-end gap-2">
          {inVehicle ? (
            <>
              <RadioWidget />
              <SpeedometerWidget />
            </>
          ) : (
            <WeaponCombatWidget />
          )}
        </div>
      </div>
    </div>
  );
}
