import {accessRoads,radius as railRadius} from '../../world/transit';
import {drawPlaces} from './placePins';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { DISTRICTS, WORLD_CONFIG, getDistrictAt } from '../../world/worldConfig';
import { ROAD_LINES, WATER_BODIES } from '../../world/roadNetwork';
import { BUILDING_COLLIDERS } from '../../data/worldLayout';
import { DISTRICT_LANDMARKS } from '../../world/districtBlueprints';
import { FAST_TRAVEL_POINTS, type FastTravelPoint } from '../../data/fastTravel';
import { MISSIONS, MISSION_LIST } from '../../data/missions';
import { OPEN_WORLD_ACTIVITIES } from '../../data/activities';
import { evaluateMissionStatus } from '../../systems/missionEngine';
import { crimeSystem } from '../../systems/crimeSystem';
import { liveWorld } from '../../systems/liveWorld';
import type { DistrictId } from '../../types/game';

interface LayerVisibility {
  districts: boolean;
  roads: boolean;
  missions: boolean;
  activities: boolean;
  fastTravel: boolean;
  vehicles: boolean;
}

const MIN_ZOOM = 0.42;
const MAX_ZOOM = 2.8;
const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

function bearingLabel(dx: number, dz: number): string {
  const deg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) % 360;
  const dir = COMPASS_POINTS[Math.round(deg / 45) % 8];
  return `${dir} ${deg}°`;
}

export function WorldMapOverlay() {
  const mapOpen = useGameStore((s) => s.mapOpen);
  const setMapOpen = useGameStore((s) => s.setMapOpen);
  const fastTravelTo = useGameStore((s) => s.fastTravelTo);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const missionStepId = useGameStore((s) => s.missionStepId);
  const completedMissions = useGameStore((s) => s.completedMissions);
  const failedMissions = useGameStore((s) => s.failedMissions);
  const choices = useGameStore((s) => s.choices);
  const unlockedActivities = useGameStore((s) => s.unlockedActivities);
  const discoveredDistricts = useGameStore((s) => s.discoveredDistricts);
  const wantedLevel = useGameStore((s) => s.wantedLevel);
  const inVehicle = useGameStore((s) => s.inVehicle);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Camera view state kept in refs for smooth 60fps pan/zoom without React churn
  const viewRef = useRef({
    cx: 0, // world X centered on map
    cz: 0, // world Z centered on map
    zoom: 0.72, // pixels per world meter base scale (adapted to canvas size)
    hoverPointId: null as string | null,
    dragging: false,
    dragMoved: false,
    lastX: 0,
    lastY: 0,
  });

  const [selectedPointId, setSelectedPointId] = useState<string>('ft_main_chowk');
  const [zoomPct, setZoomPct] = useState(72);
  const [pinMode, setPinMode] = useState(false);
  const [customWp, setCustomWp] = useState<{ x: number; z: number; label: string } | null>(
    () => liveWorld.customWaypoint,
  );
  const [playerCoords, setPlayerCoords] = useState<{ x: number; z: number; districtId: DistrictId }>({
    x: 0,
    z: 0,
    districtId: 'main_chowk',
  });
  const [layers, setLayers] = useState<LayerVisibility>({
    districts: true,
    roads: true,
    missions: true,
    activities: false,
    fastTravel: true,
    vehicles: true,
  });

  const mission = MISSIONS[activeMissionId];
  const activeStep = mission?.steps.find((s) => s.id === missionStepId);
  const missionWaypoints = useMemo(
    () => (mission?.steps ?? []).filter((s) => Boolean(s.markerPos)),
    [mission],
  );

  const selectedPoint: FastTravelPoint =
    FAST_TRAVEL_POINTS.find((p) => p.id === selectedPointId) ?? FAST_TRAVEL_POINTS[0];
  const selectedDistrict =
    DISTRICTS.find((d) => d.id === selectedPoint.districtId) ?? DISTRICTS[0];

  // Center on player when opened
  useEffect(() => {
    if (!mapOpen) return;
    const px = liveWorld.playerPos.x;
    const pz = liveWorld.playerPos.z;
    viewRef.current.cx = px;
    viewRef.current.cz = pz;
    viewRef.current.zoom = 1.65;
    setZoomPct(165);
    const curDistrict = getDistrictAt(px, pz);
    setPlayerCoords({ x: Math.round(px), z: Math.round(pz), districtId: curDistrict });
    const matchFt = FAST_TRAVEL_POINTS.find((p) => p.districtId === curDistrict);
    if (matchFt) setSelectedPointId(matchFt.id);
    setCustomWp(liveWorld.customWaypoint);
    setPinMode(false);
  }, [mapOpen]);

  const placeWaypoint = (wx: number, wz: number) => {
    const limit=Math.min(1,1550/Math.max(1,Math.hypot(wx,wz)));
    const cx=Math.round(wx*limit),cz=Math.round(wz*limit);
    const dist = DISTRICTS.find((d) => d.id === getDistrictAt(cx, cz));
    const wp = { x: cx, z: cz, label: dist?.shortLabel ?? 'Custom Pin' };
    liveWorld.customWaypoint = wp;
    setCustomWp(wp);
    setPinMode(false);
  };

  const clearWaypoint = () => {
    liveWorld.customWaypoint = null;
    setCustomWp(null);
  };

  // Helper converting world <-> screen coordinates for a canvas size
  const getScale = (w: number, h: number, zoom: number) => {
    const base = Math.min(w, h) / WORLD_CONFIG.worldSize;
    return base * (zoom / 0.58);
  };

  const screenToWorld = (sx: number, sy: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, z: 0 };
    const rect = canvas.getBoundingClientRect();
    const scale = getScale(rect.width, rect.height, viewRef.current.zoom);
    return {
      x: viewRef.current.cx + (sx - rect.width * 0.5) / scale,
      z: viewRef.current.cz + (sy - rect.height * 0.5) / scale,
    };
  };

  // Interactive canvas rendering loop
  useEffect(() => {
    if (!mapOpen) return;
    let rafId = 0;
    let lastCoordUpdate = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      if (width < 20 || height < 20) return;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      const v = viewRef.current;
      const scale = getScale(width, height, v.zoom);
      const halfW = width * 0.5;
      const halfH = height * 0.5;
      const toScreen = (wx: number, wz: number) => ({
        x: halfW + (wx - v.cx) * scale,
        y: halfH + (wz - v.cz) * scale,
      });

      // Outer ink background
      ctx.fillStyle = '#0f0d0b';
      ctx.fillRect(0, 0, width, height);

      const origin=toScreen(0,0);
      const disc=(r:number)=>{ctx.beginPath();ctx.arc(origin.x,origin.y,r*scale,0,2*Math.PI);};
      disc(1700);ctx.clip();
      for(const [radius,color] of [[1700,'#72654c'],[1580,'#1a412e'],[1120,'#43563c']] as const){
        disc(radius);ctx.fillStyle=color;ctx.fill();
      }
      ctx.strokeStyle='#efc263';
      ctx.lineWidth=Math.max(1.5,4*scale);
      ctx.beginPath();
      ctx.arc(origin.x,origin.y,railRadius*scale,Math.PI/2,Math.PI*1.5);
      ctx.stroke();
      ctx.strokeStyle='#d2ccc0';
      for(const [x,z,endX,endZ,width] of accessRoads){
        const p=toScreen(x,z),q=toScreen(endX,endZ);
        ctx.lineWidth=Math.max(2,width*scale);
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
      }
      // Subtle 10x10 chunk grid
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.08)';
      ctx.lineWidth = 1;
      for (let g = -600; g <= 600; g += WORLD_CONFIG.chunkSize) {
        const a = toScreen(g, -600);
        const b = toScreen(g, 600);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        const c = toScreen(-600, g);
        const d = toScreen(600, g);
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      }

      // 8 Districts shaded zones & borders
      if (layers.districts) {
        for (const dist of DISTRICTS) {
          const tl = toScreen(dist.bounds.minX, dist.bounds.minZ);
          const br = toScreen(dist.bounds.maxX, dist.bounds.maxZ);
          const isDisc = discoveredDistricts.includes(dist.id);
          const isSel = selectedPoint.districtId === dist.id;
          ctx.fillStyle = dist.color;
          ctx.globalAlpha = isSel ? 0.24 : isDisc ? 0.14 : 0.07;
          ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
          ctx.globalAlpha = isSel ? 0.72 : 0.28;
          ctx.strokeStyle = isSel ? '#f2e8d5' : dist.color;
          ctx.lineWidth = isSel ? 2 : 1;
          ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
          ctx.globalAlpha = 1;
        }
      }

      // Water bodies (Ganga River & ponds)
      ctx.fillStyle = '#204959';
      for (const wb of WATER_BODIES) {
        const tl = toScreen(wb.x - wb.width * 0.5, wb.z - wb.depth * 0.5);
        ctx.fillRect(tl.x, tl.y, wb.width * scale, wb.depth * scale);
      }

      // Interconnected Multi-Lane Purvanchal Road Network
      if (layers.roads) {
        for (const r of ROAD_LINES) {
          ctx.fillStyle = r.tier === 'highway' ? '#464d54' : r.tier === 'arterial' ? '#3a4046' : '#30353a';
          if (r.orientation === 'ew') {
            const tl = toScreen(r.from, r.coord - r.width * 0.5);
            ctx.fillRect(tl.x, tl.y, (r.to - r.from) * scale, Math.max(1.5, r.width * scale));
            if (r.hasMedian) {
              ctx.strokeStyle = 'rgba(240, 198, 74, 0.62)';
              ctx.lineWidth = 1;
              ctx.setLineDash([6, 6]);
              const m1 = toScreen(r.from, r.coord);
              const m2 = toScreen(r.to, r.coord);
              ctx.beginPath();
              ctx.moveTo(m1.x, m1.y);
              ctx.lineTo(m2.x, m2.y);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          } else {
            const tl = toScreen(r.coord - r.width * 0.5, r.from);
            ctx.fillRect(tl.x, tl.y, Math.max(1.5, r.width * scale), (r.to - r.from) * scale);
            if (r.hasMedian) {
              ctx.strokeStyle = 'rgba(240, 198, 74, 0.62)';
              ctx.lineWidth = 1;
              ctx.setLineDash([6, 6]);
              const m1 = toScreen(r.coord, r.from);
              const m2 = toScreen(r.coord, r.to);
              ctx.beginPath();
              ctx.moveTo(m1.x, m1.y);
              ctx.lineTo(m2.x, m2.y);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }
      }

      // Core town buildings & outer district landmarks
      ctx.fillStyle = 'rgba(130, 114, 92, 0.55)';
      for (const b of BUILDING_COLLIDERS) {
        const tl = toScreen(b.x - b.width * 0.5, b.z - b.depth * 0.5);
        const bw = Math.max(1.5, b.width * scale);
        const bd = Math.max(1.5, b.depth * scale);
        ctx.fillStyle =
          b.kind === 'mansion'
            ? 'rgba(156, 58, 50, 0.85)'
            : b.kind === 'police'
              ? 'rgba(63, 98, 148, 0.85)'
              : 'rgba(128, 114, 94, 0.5)';
        ctx.fillRect(tl.x, tl.y, bw, bd);
      }
      for (const lm of DISTRICT_LANDMARKS) {
        const s = lm.structure;
        const tl = toScreen(s.x - s.width * 0.5, s.z - s.depth * 0.5);
        ctx.fillStyle = s.id.startsWith('venue_') ? s.trimColor : 'rgba(182, 152, 108, 0.45)';
        ctx.fillRect(tl.x, tl.y, Math.max(2, s.width * scale), Math.max(2, s.depth * scale));
      }

      // District name labels
      if (layers.districts) {
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.max(10, Math.min(13, Math.round(11 * v.zoom / 0.72)))}px "JetBrains Mono", monospace`;
        for (const dist of DISTRICTS) {
          const lx = (dist.bounds.minX + dist.bounds.maxX) * 0.5;
          const lz = (dist.bounds.minZ + dist.bounds.maxZ) * 0.5;
          const lp = toScreen(lx, lz);
          ctx.fillStyle = 'rgba(15, 13, 11, 0.75)';
          ctx.fillText(dist.shortLabel.toUpperCase(), lp.x + 1, lp.y + 1);
          ctx.fillStyle = discoveredDistricts.includes(dist.id)
            ? 'rgba(242, 232, 213, 0.85)'
            : 'rgba(186, 174, 152, 0.52)';
          ctx.fillText(dist.shortLabel.toUpperCase(), lp.x, lp.y);
        }
      }

      // Vehicles & active police units
      if (layers.vehicles) {
        for (const vid in liveWorld.vehicles) {
          const fv = liveWorld.vehicles[vid];
          if (!fv.visible) continue;
          const p = toScreen(fv.x, fv.z);
          if (vid === 'hero_motorcycle') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.PI * 0.25);
            ctx.fillStyle = '#c8372d';
            ctx.strokeStyle = '#f2e8d5';
            ctx.lineWidth = 1;
            ctx.fillRect(-4, -4, 8, 8);
            ctx.strokeRect(-4, -4, 8, 8);
            ctx.restore();
          } else {
            ctx.fillStyle = '#c4b69e';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Police roadblocks & pursuit jeeps
      const flash = Math.floor(now * 0.006) % 2 === 0;
      for (let i = 0; i < liveWorld.roadblocks.length; i++) {
        const rb = liveWorld.roadblocks[i];
        if (!rb.active) continue;
        const p = toScreen(rb.x, rb.z);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(p.x - 6, p.y - 3, 12, 6);
      }
      for (let i = 0; i < liveWorld.policeUnits.length; i++) {
        const pu = liveWorld.policeUnits[i];
        if (!pu.active) continue;
        const p = toScreen(pu.x, pu.z);
        ctx.fillStyle = flash ? '#3b82f6' : '#ef4444';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mission step waypoints & active guidance path
      if (layers.missions) {
        const playerPt = toScreen(liveWorld.playerPos.x, liveWorld.playerPos.z);
        if (liveWorld.activeMarkerPos) {
          const targetPt = toScreen(liveWorld.activeMarkerPos.x, liveWorld.activeMarkerPos.z);
          ctx.strokeStyle = 'rgba(217, 164, 65, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(playerPt.x, playerPt.y);
          ctx.lineTo(targetPt.x, targetPt.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        missionWaypoints.forEach((st, idx) => {
          if (!st.markerPos) return;
          const pt = toScreen(st.markerPos.x, st.markerPos.z);
          const isActive = st.id === missionStepId;
          if (isActive) {
            const pulse = 9 + Math.sin(now * 0.006) * 3.5;
            ctx.strokeStyle = 'rgba(242, 184, 75, 0.7)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pulse, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = isActive ? '#f2b84b' : 'rgba(217, 164, 65, 0.45)';
          ctx.strokeStyle = '#12100e';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, isActive ? 6.5 : 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (isActive) {
            ctx.fillStyle = '#f5dfb0';
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(st.markerLabel || st.title, pt.x + 10, pt.y + 3);
          } else if (v.zoom > 1.0) {
            ctx.fillStyle = '#12100e';
            ctx.font = 'bold 7px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(String(idx + 1), pt.x, pt.y + 2.5);
          }
        });
      }

      // Optional layer: available mission givers & open-world activities
      if (layers.activities) {
        const rep = crimeSystem.toSaveState().gangReputation;
        for (const m of MISSION_LIST) {
          const mp = m.steps[0]?.markerPos;
          if (!mp || m.id === activeMissionId) continue;
          const st = evaluateMissionStatus(m, {
            activeMissionId,
            completedMissions,
            failedMissions,
            choices,
            gangReputation: rep,
          });
          if (st.status !== 'available') continue;
          const p = toScreen(mp.x, mp.z);
          ctx.fillStyle = m.category === 'main' ? '#e5a93c' : '#a78bfa';
          ctx.strokeStyle = '#12100e';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        for (const act of OPEN_WORLD_ACTIVITIES) {
          if (act.id.startsWith('venue_') || !unlockedActivities.includes(act.id)) continue;
          const p = toScreen(act.pos.x, act.pos.z);
          ctx.fillStyle = act.color;
          ctx.strokeStyle = '#12100e';
          ctx.lineWidth = 1;
          ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
          ctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7);
        }
      }

      // Fast Travel pins
      if (layers.fastTravel) {
        for (const pt of FAST_TRAVEL_POINTS) {
          const sp = toScreen(pt.pos.x, pt.pos.z);
          const isSel = pt.id === selectedPointId;
          const isHover = pt.id === v.hoverPointId;
          const r = isSel ? 9 : isHover ? 8 : 6.5;

          if (isSel) {
            ctx.strokeStyle = 'rgba(94, 194, 183, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, r + 5, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = isSel ? '#5ec2b7' : isHover ? '#8ee0d6' : '#244b48';
          ctx.strokeStyle = '#f2e8d5';
          ctx.lineWidth = isSel ? 2 : 1.3;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Tiny inner diamond
          ctx.fillStyle = isSel ? '#111615' : '#f2e8d5';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y - 3);
          ctx.lineTo(sp.x + 3, sp.y);
          ctx.lineTo(sp.x, sp.y + 3);
          ctx.lineTo(sp.x - 3, sp.y);
          ctx.closePath();
          ctx.fill();

          if (isSel || isHover || v.zoom >= 2.2) {
            ctx.font = `${isSel ? 'bold ' : ''}10px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(15, 13, 11, 0.85)';
            ctx.fillText(pt.label, sp.x + 1, sp.y - r - 5);
            ctx.fillStyle = isSel ? '#8ee0d6' : '#e6dcc8';
            ctx.fillText(pt.label, sp.x, sp.y - r - 6);
          }
        }
      }

      drawPlaces(ctx,toScreen,scale,false,layers.activities);
      // Player-placed custom local waypoint marker + dashed route line
      if (liveWorld.customWaypoint) {
        const playerPt = toScreen(liveWorld.playerPos.x, liveWorld.playerPos.z);
        const wpPt = toScreen(liveWorld.customWaypoint.x, liveWorld.customWaypoint.z);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(playerPt.x, playerPt.y);
        ctx.lineTo(wpPt.x, wpPt.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const wpPulse = 9 + Math.sin(now * 0.007) * 3;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(wpPt.x, wpPt.y, wpPulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.translate(wpPt.x, wpPt.y);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0e1318';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();

        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(15, 13, 11, 0.88)';
        ctx.fillText('WAYPOINT', wpPt.x + 11, wpPt.y + 4);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText('WAYPOINT', wpPt.x + 10, wpPt.y + 3);
      }

      // Live Player marker + pulse
      const pp = toScreen(liveWorld.playerPos.x, liveWorld.playerPos.z);
      const pPulse = 10 + Math.sin(now * 0.005) * 3;
      ctx.strokeStyle = 'rgba(245, 240, 230, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, pPulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(-liveWorld.playerYaw);
      ctx.fillStyle = '#f5f0e6';
      ctx.strokeStyle = '#c8372d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(6, 7);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // World border frame & compass N badge
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.45)';
      ctx.lineWidth = 2;
      disc(1199);ctx.stroke();
      ctx.fillStyle='#ffe6ab';ctx.textAlign='center';ctx.font='bold 12px sans-serif';
      for(const [label,x,z] of [['Ganga Ghat',665,-515],['Wildlife Reserve',0,946],['Vindhya Hills',480,-990],['GANGA',-715,-556]] as const){
        const p=toScreen(x,z);ctx.fillText(label,p.x,p.y);
      }

      ctx.restore();

      if (now - lastCoordUpdate > 260) {
        lastCoordUpdate = now;
        const px = liveWorld.playerPos.x;
        const pz = liveWorld.playerPos.z;
        setPlayerCoords({ x: Math.round(px), z: Math.round(pz), districtId: getDistrictAt(px, pz) });
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [mapOpen, discoveredDistricts, layers, activeMissionId, missionStepId, missionWaypoints, completedMissions, failedMissions, choices, unlockedActivities, selectedPointId, selectedPoint.districtId]);

  if (!mapOpen) return null;

  const findNearestPin = (sx: number, sy: number): FastTravelPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scale = getScale(rect.width, rect.height, viewRef.current.zoom);
    const halfW = rect.width * 0.5;
    const halfH = rect.height * 0.5;
    let best: FastTravelPoint | null = null;
    let bestD = 18;
    for (const pt of FAST_TRAVEL_POINTS) {
      const px = halfW + (pt.pos.x - viewRef.current.cx) * scale;
      const py = halfH + (pt.pos.z - viewRef.current.cz) * scale;
      const d = Math.hypot(px - sx, py - sy);
      if (d < bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    viewRef.current.dragging = true;
    viewRef.current.dragMoved = false;
    viewRef.current.lastX = e.clientX;
    viewRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (viewRef.current.dragging) {
      const dx = e.clientX - viewRef.current.lastX;
      const dy = e.clientY - viewRef.current.lastY;
      if (Math.hypot(dx, dy) > 2) viewRef.current.dragMoved = true;
      const scale = getScale(rect.width, rect.height, viewRef.current.zoom);
      viewRef.current.cx = Math.max(-1700, Math.min(1700, viewRef.current.cx - dx / scale));
      viewRef.current.cz = Math.max(-1700, Math.min(1700, viewRef.current.cz - dy / scale));
      viewRef.current.lastX = e.clientX;
      viewRef.current.lastY = e.clientY;
    } else {
      const pin = findNearestPin(sx, sy);
      viewRef.current.hoverPointId = pin?.id ?? null;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = viewRef.current.dragMoved;
    viewRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!wasDrag) {
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (pinMode || e.shiftKey || e.button === 2) {
        const w = screenToWorld(sx, sy);
        if (Math.hypot(w.x,w.z) < WORLD_CONFIG.playableHalf-3) {
          placeWaypoint(w.x, w.z);
        }
        return;
      }
      const pin = findNearestPin(sx, sy);
      if (pin) {
        setSelectedPointId(pin.id);
      } else {
        const w = screenToWorld(sx, sy);
        if (Math.hypot(w.x,w.z) < WORLD_CONFIG.playableHalf-3) {
          const distId = getDistrictAt(w.x, w.z);
          const matchFt = FAST_TRAVEL_POINTS.find((p) => p.districtId === distId);
          if (matchFt) setSelectedPointId(matchFt.id);
        }
      }
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (Math.hypot(w.x,w.z) < WORLD_CONFIG.playableHalf-3) {
      placeWaypoint(w.x, w.z);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pin = findNearestPin(e.clientX - rect.left, e.clientY - rect.top);
    if (pin) fastTravelTo(pin.id);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, viewRef.current.zoom * factor));
    viewRef.current.zoom = next;
    setZoomPct(Math.round(next * 100));
  };

  const adjustZoom = (delta: number) => {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, viewRef.current.zoom + delta));
    viewRef.current.zoom = next;
    setZoomPct(Math.round(next * 100));
  };

  const centerOnPlayer = () => {
    viewRef.current.cx = liveWorld.playerPos.x;
    viewRef.current.cz = liveWorld.playerPos.z;
    viewRef.current.zoom = 1.15;
    setZoomPct(115);
  };

  const resetView = () => {
    viewRef.current.cx = 0;
    viewRef.current.cz = 0;
    viewRef.current.zoom = 0.54;
    setZoomPct(54);
  };

  const distToSelected = Math.round(
    Math.hypot(selectedPoint.pos.x - playerCoords.x, selectedPoint.pos.z - playerCoords.z),
  );
  const bearingToSelected = bearingLabel(
    selectedPoint.pos.x - playerCoords.x,
    selectedPoint.pos.z - playerCoords.z,
  );
  const distToWp = customWp
    ? Math.round(Math.hypot(customWp.x - playerCoords.x, customWp.z - playerCoords.z))
    : 0;
  const bearingToWp = customWp
    ? bearingLabel(customWp.x - playerCoords.x, customWp.z - playerCoords.z)
    : '';

  const playerDistrict = DISTRICTS.find((d) => d.id === playerCoords.districtId);

  return (
    <div role="dialog" aria-label="World map" className="fixed inset-0 z-40 flex flex-col bg-[#0e0c0a]/96 text-[#f2e8d5]">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-white/12 bg-[#141210]">
        <div className="flex items-center gap-3">
          <Compass className="w-5 h-5 text-[#d9a441]" />
          <div>
            <div className="text-[10px] font-mono tracking-[0.22em] text-[#d9a441]">
              PURVANCHAL ATLAS · MIRZAPUR
            </div>
            <h2 className="font-display text-2xl leading-none tracking-wide text-[#f2e8d5]">
              Mirzapur World Map
            </h2>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-4 text-[11px] font-mono text-[#c4b69e]">
          <span>
            YOU: <strong className="text-[#f2e8d5]">{playerDistrict?.shortLabel ?? 'Main Chowk'}</strong>{' '}
            ({playerCoords.x}, {playerCoords.z})
          </span>
          <span className="h-3.5 w-px bg-white/15" />
          <span>
            DISCOVERED: <strong className="text-[#d9a441]">{discoveredDistricts.length}/8</strong>
          </span>
          {wantedLevel > 0 && (
            <>
              <span className="h-3.5 w-px bg-white/15" />
              <span className="text-[#ef4444] font-semibold">WANTED {wantedLevel}★</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMapOpen(false)}
          className="h-9 px-3 flex items-center gap-1.5 rounded border border-white/15 bg-[#1d1915] hover:border-[#d9a441] text-xs font-mono text-[#f2e8d5] transition-colors cursor-pointer"
          aria-label="Close World Map"
        >
          <X className="w-4 h-4 text-[#d9a441]" />
          CLOSE (M)
        </button>
      </div>

      {/* Main Content: Interactive Map Canvas + District & Fast Travel Sidebar */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Interactive Canvas Viewport */}
        <div ref={wrapRef} className="relative flex-1 min-h-[300px] overflow-hidden bg-[#0f0d0b]">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            onContextMenu={handleContextMenu}
            onWheel={handleWheel}
            className={`w-full h-full block touch-none ${
              pinMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
            }`}
          />

          {/* Top-left floating Layer Toggles */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 bg-[#141210]/90 border border-white/12 rounded p-1.5">
            <Layers className="w-3.5 h-3.5 text-[#d9a441] mx-1" />
            {(
              [
                ['districts', 'Districts'],
                ['roads', 'Roads'],
                ['missions', 'Mission'],
                ['activities', 'Jobs & Spots'],
                ['fastTravel', 'Fast Travel'],
                ['vehicles', 'Vehicles'],
              ] as Array<[keyof LayerVisibility, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={`px-2 py-1 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                  layers[key]
                    ? 'bg-[#d9a441]/25 border border-[#d9a441]/60 text-[#f5dfb0]'
                    : 'bg-white/5 border border-transparent text-[#8f8370] hover:text-[#e3d9c5]'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="h-4 w-px bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={() => setPinMode((v) => !v)}
              title="Click map (or right-click anytime) to place a custom waypoint"
              className={`px-2 py-1 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                pinMode
                  ? 'bg-[#38bdf8]/30 border border-[#38bdf8]/80 text-[#e0f2fe]'
                  : 'bg-white/5 border border-transparent text-[#7dd3fc] hover:bg-[#38bdf8]/15'
              }`}
            >
              {pinMode ? 'Click Map…' : 'Pin Waypoint'}
            </button>
            {customWp && (
              <button
                type="button"
                onClick={clearWaypoint}
                className="px-2 py-1 rounded text-[10px] font-mono bg-white/5 text-[#c4b69e] hover:text-white cursor-pointer"
              >
                Clear Pin
              </button>
            )}
          </div>

          {/* Bottom-left Legend */}
          <div className="absolute bottom-3 left-3 hidden sm:flex items-center gap-3 bg-[#141210]/90 border border-white/12 rounded px-3 py-1.5 text-[10px] font-mono text-[#c4b69e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f5f0e6] border border-[#c8372d]" /> You
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f2b84b]" /> Objective
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-[#38bdf8]" /> Waypoint
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5ec2b7]" /> Fast Travel
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-[#c8372d]" /> Bike
            </span>
          </div>

          {/* Bottom-right Zoom Controls */}
          <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-[#141210]/92 border border-white/15 rounded p-1">
            <button
              type="button"
              onClick={() => adjustZoom(-0.22)}
              title="Zoom out"
              className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/10 text-[#f2e8d5] cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-11 text-center font-mono text-[11px] tabular-nums text-[#d9a441]">
              {zoomPct}%
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(0.22)}
              title="Zoom in"
              className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/10 text-[#f2e8d5] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <span className="h-5 w-px bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={centerOnPlayer}
              title="Center on player"
              className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/10 text-[#f2e8d5] cursor-pointer"
            >
              <Crosshair className="w-4 h-4 text-[#5ec2b7]" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Reset map view"
              className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/10 text-[#f2e8d5] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#c4b69e]" />
            </button>
          </div>
        </div>

        {/* Right Side Panel: Selected Destination & 8 Districts List */}
        <aside className="w-full lg:w-[320px] xl:w-[340px] border-t lg:border-t-0 lg:border-l border-white/12 bg-[#141210] flex flex-col max-h-[42vh] lg:max-h-none">
          {/* Active Mission Card */}
          {activeStep && (
            <div className="px-4 py-3 border-b border-white/10 bg-[#1a1612]">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#d9a441] tracking-wider">
                <span>ACTIVE OBJECTIVE</span>
                {activeStep.markerPos && (
                  <span>
                    {Math.round(
                      Math.hypot(
                        activeStep.markerPos.x - playerCoords.x,
                        activeStep.markerPos.z - playerCoords.z,
                      ),
                    )}
                    m ·{' '}
                    {bearingLabel(
                      activeStep.markerPos.x - playerCoords.x,
                      activeStep.markerPos.z - playerCoords.z,
                    )}
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold text-[#f2e8d5] mt-0.5">{activeStep.title}</div>
              <p className="text-[11px] text-[#b8aa94] leading-snug mt-0.5">{activeStep.objective}</p>
            </div>
          )}

          {/* Custom Local Waypoint Card */}
          {customWp && (
            <div className="px-4 py-2.5 border-b border-white/10 bg-[#11191f] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono tracking-wider text-[#38bdf8]">
                  CUSTOM WAYPOINT · {distToWp}m · {bearingToWp}
                </div>
                <div className="text-xs text-[#e0f2fe] truncate">
                  {customWp.label} ({customWp.x}, {customWp.z})
                </div>
              </div>
              <button
                type="button"
                onClick={clearWaypoint}
                className="px-2 py-1 text-[10px] font-mono rounded border border-white/15 bg-white/5 hover:bg-white/10 text-[#d8e6f2] cursor-pointer shrink-0"
              >
                Clear
              </button>
            </div>
          )}

          {/* Selected Fast Travel Card */}
          <div className="px-4 py-3.5 border-b border-white/12">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 text-[10px] font-mono tracking-wider text-[#5ec2b7]">
                <MapPin className="w-3.5 h-3.5" />
                <span>FAST TRAVEL</span>
              </div>
              <span className="text-[10px] font-mono text-[#b8aa94] tabular-nums">
                {distToSelected}m · {bearingToSelected}
              </span>
            </div>
            <div className="text-base font-semibold text-[#f2e8d5]">{selectedPoint.label}</div>
            <div className="text-[11px] text-[#d9a441] font-mono mt-0.5">
              {selectedDistrict.name}
            </div>
            <p className="text-xs text-[#b8aa94] mt-1 leading-relaxed">
              {selectedDistrict.description}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => fastTravelTo(selectedPoint.id)}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded bg-[#c8372d] hover:bg-[#b52f26] text-white text-xs font-mono font-semibold tracking-wider transition-colors cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                {inVehicle ? 'TRAVEL WITH VEHICLE' : 'FAST TRAVEL'}
              </button>
              <button
                type="button"
                onClick={() => placeWaypoint(selectedPoint.pos.x, selectedPoint.pos.z)}
                className="px-3 py-2.5 rounded border border-[#38bdf8]/45 bg-[#121c22] hover:bg-[#192830] text-[#7dd3fc] text-xs font-mono font-medium cursor-pointer"
                title="Pin this location on the radar minimap"
              >
                Pin
              </button>
            </div>
          </div>

          {/* All 8 Districts Directory */}
          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
            <div className="px-1.5 pb-1 text-[10px] font-mono tracking-widest text-[#9e917b]">
              DISTRICTS & SERVICES · DOUBLE-CLICK TO TRAVEL
            </div>
            {FAST_TRAVEL_POINTS.map((pt) => {
              const dist = DISTRICTS.find((d) => d.id === pt.districtId);
              const isSel = pt.id === selectedPointId;
              const isHere = Math.hypot(pt.pos.x-playerCoords.x,pt.pos.z-playerCoords.z)<15;
              const isDisc = discoveredDistricts.includes(pt.districtId);
              const meters = Math.round(
                Math.hypot(pt.pos.x - playerCoords.x, pt.pos.z - playerCoords.z),
              );
              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => {
                    setSelectedPointId(pt.id);
                    viewRef.current.cx = pt.pos.x;
                    viewRef.current.cz = pt.pos.z;
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded border text-left transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-[#23201c] border-[#5ec2b7]/70'
                      : 'bg-[#171411] border-white/8 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: dist?.color ?? '#d9a441' }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-[#f2e8d5] truncate">
                          {pt.label}
                        </span>
                        {isHere && (
                          <span className="text-[9px] font-mono text-[#5ec2b7]">YOU</span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#9e917b] truncate">{pt.subtitle}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-mono tabular-nums text-[#c4b69e]">
                      {meters}m
                    </div>
                    <div className="text-[9px] font-mono text-[#887c68]">
                      {isDisc ? 'OPEN' : 'NEW'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
