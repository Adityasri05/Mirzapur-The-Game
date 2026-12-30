import type { DistrictId } from '../types/game';
import { chunkKey, worldToChunk } from '../world/worldConfig';

export type SeatFurnitureKind = 'charpai' | 'bench' | 'tea_bench' | 'stool' | 'chair';

export interface SeatFurnitureDef {
  id: string;
  kind: SeatFurnitureKind;
  districtId: DistrictId;
  interiorId?: string;
  x: number;
  y: number;
  z: number;
  /** Facing direction of the furniture front (-Z local = forward for seated NPC) */
  yaw: number;
  seatHeight: number;
  /** Height of ground/footrest beneath seated actor's feet */
  footHeight: number;
  /** Number of seat slots positioned along local X */
  slotOffsetsX: number[];
  /** Optional local Z offset of seat center relative to furniture pivot */
  slotOffsetZ?: number;
  accentColor?: string;
  woodColor?: string;
}

export interface SeatAnchor {
  id: string;
  furnitureId: string;
  kind: SeatFurnitureKind;
  districtId: DistrictId;
  chunkKey: string;
  interiorId?: string;
  x: number;
  y: number;
  seatHeight: number;
  footHeight: number;
  z: number;
  /** World yaw matching CharacterMesh forward (-Z local) */
  yaw: number;
  occupantId: string | null;
}

export interface SeatRegistryStats {
  totalFurniture: number;
  totalSeats: number;
  occupiedSeats: number;
  freeSeats: number;
  doubleOccupancyCount: number;
  invalidHeightCount: number;
  districtsCovered: number;
}

/**
 * Hand-verified exterior seating furniture placed strictly outside roads & building colliders
 * across ALL 8 Mirzapur districts. Existing 'sit' NPCs from npcPopulation.ts sit on real
 * tea benches, wooden benches, charpais, stools, and chairs with zero midair floating.
 */
export const EXTERIOR_SEAT_FURNITURE: SeatFurnitureDef[] = [
  // === 1. MAIN CHOWK (Tea Stall, Bazaar, Old Quarters) ===
  // Directly under npc_tea_cust_1 (-7.25, 7.25) facing ~South/East
  {
    id: 'furn_chowk_tea_bench_1',
    kind: 'tea_bench',
    districtId: 'main_chowk',
    x: -7.25,
    y: 0,
    z: 7.25,
    yaw: Math.PI * 0.9,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, 0.72],
    woodColor: '#6d4c31',
  },
  // Directly under npc_tea_cust_2 (-9.65, 7.25)
  {
    id: 'furn_chowk_tea_bench_2',
    kind: 'tea_bench',
    districtId: 'main_chowk',
    x: -9.65,
    y: 0,
    z: 7.25,
    yaw: -Math.PI * 0.85,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.36, 0.36],
    woodColor: '#65442b',
  },
  // Tea stall round stools flanking counter for additional chowk ambiance
  {
    id: 'furn_chowk_stool_1',
    kind: 'stool',
    districtId: 'main_chowk',
    x: -8.45,
    y: 0,
    z: 8.65,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0],
    accentColor: '#9c4e2f',
  },
  {
    id: 'furn_chowk_stool_2',
    kind: 'stool',
    districtId: 'main_chowk',
    x: -6.15,
    y: 0,
    z: 8.5,
    yaw: 0.35,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0],
    accentColor: '#3f6275',
  },
  // Replaces legacy AmbientProps bench at (-13.2, 8.6) with real anchor
  {
    id: 'furn_chowk_bench_west',
    kind: 'bench',
    districtId: 'main_chowk',
    x: -13.2,
    y: 0,
    z: 8.6,
    yaw: Math.PI,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#684a31',
  },
  // Replaces legacy AmbientProps bench at (0.8, -6.8) facing bazaar road (+Z)
  {
    id: 'furn_chowk_bench_north',
    kind: 'bench',
    districtId: 'main_chowk',
    x: 0.8,
    y: 0,
    z: -6.8,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#684a31',
  },
  // Directly under Main Chowk elder at (2.0, 12.2) facing North (0)
  {
    id: 'furn_chowk_charpai_elder',
    kind: 'charpai',
    districtId: 'main_chowk',
    x: 2.0,
    y: 0,
    z: 12.2,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, 0.62],
    woodColor: '#6a472b',
    accentColor: '#c39c67',
  },
  // Bazaar veranda bench across from tea stall
  {
    id: 'furn_chowk_bazaar_bench',
    kind: 'bench',
    districtId: 'main_chowk',
    x: -10.5,
    y: 0,
    z: -6.9,
    yaw: Math.PI,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#5f4027',
  },

  // === 2. RESIDENTIAL MOHALLA ===
  // Directly under Bholanath Ji (-195, 88) facing South (PI)
  {
    id: 'furn_mohalla_charpai_1',
    kind: 'charpai',
    districtId: 'residential_mohalla',
    x: -195,
    y: 0,
    z: 88,
    yaw: Math.PI,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, -0.62],
    accentColor: '#bf955e',
  },
  {
    id: 'furn_mohalla_bench_1',
    kind: 'bench',
    districtId: 'residential_mohalla',
    x: -182,
    y: 0,
    z: 92,
    yaw: Math.PI * 0.5,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
  },
  {
    id: 'furn_mohalla_stool_1',
    kind: 'stool',
    districtId: 'residential_mohalla',
    x: -193.2,
    y: 0,
    z: 88.6,
    yaw: -Math.PI * 0.5,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0],
    accentColor: '#7a4b34',
  },

  // === 3. TRIPATHI ESTATE ===
  {
    id: 'furn_estate_bench_1',
    kind: 'bench',
    districtId: 'tripathi_estate',
    x: 231,
    y: 0,
    z: -224,
    yaw: -Math.PI * 0.5,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#4e2d1b',
  },
  {
    id: 'furn_estate_bench_2',
    kind: 'bench',
    districtId: 'tripathi_estate',
    x: 249,
    y: 0,
    z: -224,
    yaw: Math.PI * 0.5,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#4e2d1b',
  },
  {
    id: 'furn_estate_chair_guard',
    kind: 'chair',
    districtId: 'tripathi_estate',
    x: 234.5,
    y: 0,
    z: -229,
    yaw: Math.PI,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
    woodColor: '#52301d',
  },

  // === 4. ADMIN / THANA ===
  // Directly under Kishore Lal (232, 218)
  {
    id: 'furn_thana_bench_1',
    kind: 'bench',
    districtId: 'admin_thana',
    x: 232,
    y: 0,
    z: 218,
    yaw: Math.PI * 0.3,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, 0.55],
    woodColor: '#5c4632',
  },
  {
    id: 'furn_thana_bench_2',
    kind: 'bench',
    districtId: 'admin_thana',
    x: 247.5,
    y: 0,
    z: 222,
    yaw: -Math.PI * 0.5,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
  },
  {
    id: 'furn_thana_chair_1',
    kind: 'chair',
    districtId: 'admin_thana',
    x: 236.5,
    y: 0,
    z: 226.5,
    yaw: Math.PI,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
  },

  // === 5. INDUSTRIAL YARDS ===
  {
    id: 'furn_ind_bench_1',
    kind: 'tea_bench',
    districtId: 'industrial_yards',
    x: 335.5,
    y: 0,
    z: -22.5,
    yaw: Math.PI,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#69503a',
  },
  {
    id: 'furn_ind_stool_1',
    kind: 'stool',
    districtId: 'industrial_yards',
    x: 338.2,
    y: 0,
    z: -22.2,
    yaw: -Math.PI * 0.4,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0],
    accentColor: '#3f5260',
  },
  {
    id: 'furn_ind_charpai_1',
    kind: 'charpai',
    districtId: 'industrial_yards',
    x: 348.5,
    y: 0,
    z: -21.5,
    yaw: -Math.PI * 0.5,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.45, 0.45],
    accentColor: '#b59462',
  },

  // === 6. HIGHWAY CORRIDOR (Dhaba & Garage) ===
  // Directly under dhaba trucker (-132, 380)
  {
    id: 'furn_hwy_charpai_1',
    kind: 'charpai',
    districtId: 'highway_corridor',
    x: -132,
    y: 0,
    z: 380,
    yaw: Math.PI * 0.9,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, 0.62],
    accentColor: '#c79f68',
  },
  // Directly under Karan (-138, 380)
  {
    id: 'furn_hwy_charpai_2',
    kind: 'charpai',
    districtId: 'highway_corridor',
    x: -138,
    y: 0,
    z: 380,
    yaw: -Math.PI * 0.85,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, -0.62],
    accentColor: '#bd935c',
  },
  {
    id: 'furn_hwy_garage_bench',
    kind: 'tea_bench',
    districtId: 'highway_corridor',
    x: -221,
    y: 0,
    z: 376,
    yaw: Math.PI,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
  },

  // === 7. RURAL FARMLAND ===
  // Directly under Mukhiya Ji (-242, -275)
  {
    id: 'furn_rural_charpai_1',
    kind: 'charpai',
    districtId: 'rural_farmland',
    x: -242,
    y: 0,
    z: -275,
    yaw: Math.PI * 0.2,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0, 0.62],
    accentColor: '#c9a66b',
  },
  {
    id: 'furn_rural_charpai_2',
    kind: 'charpai',
    districtId: 'rural_farmland',
    x: -183,
    y: 0,
    z: -297,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.45, 0.45],
    accentColor: '#b9935a',
  },

  // === 8. RIVERFRONT OUTSKIRTS ===
  {
    id: 'furn_river_bench_1',
    kind: 'bench',
    districtId: 'riverfront_outskirts',
    x: 294,
    y: 0,
    z: -508,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.42, 0.42],
    woodColor: '#69533d',
  },
  {
    id: 'furn_river_stool_1',
    kind: 'stool',
    districtId: 'riverfront_outskirts',
    x: 305.5,
    y: 0,
    z: -507.5,
    yaw: 0.2,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [0],
    accentColor: '#5c6e78',
  },
];

/**
 * Interior seat anchors aligned directly to existing chairs/sofas inside InteriorRealm.
 */
export const INTERIOR_SEAT_FURNITURE: SeatFurnitureDef[] = [
  {
    id: 'furn_int_hv_kaleen_chair',
    kind: 'chair',
    districtId: 'tripathi_estate',
    interiorId: 'tripathi_haveli',
    x: -6,
    y: 0,
    z: -6.7,
    yaw: Math.PI,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
  },
  {
    id: 'furn_int_hv_guest1',
    kind: 'chair',
    districtId: 'tripathi_estate',
    interiorId: 'tripathi_haveli',
    x: -7.0,
    y: 0,
    z: -3.7,
    yaw: 0,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
  },
  {
    id: 'furn_int_hv_guest2',
    kind: 'chair',
    districtId: 'tripathi_estate',
    interiorId: 'tripathi_haveli',
    x: -5.0,
    y: 0,
    z: -3.7,
    yaw: 0,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
  },
  {
    id: 'furn_int_ps_c1',
    kind: 'chair',
    districtId: 'admin_thana',
    interiorId: 'police_station',
    x: -5.5,
    y: 0,
    z: -5.1,
    yaw: Math.PI,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
  },
  {
    id: 'furn_int_ps_c2',
    kind: 'chair',
    districtId: 'admin_thana',
    interiorId: 'police_station',
    x: -5.5,
    y: 0,
    z: -2.5,
    yaw: 0,
    seatHeight: 0.45,
    footHeight: 0,
    slotOffsetsX: [0],
  },
  {
    id: 'furn_int_dh_bench1',
    kind: 'tea_bench',
    districtId: 'highway_corridor',
    interiorId: 'highway_dhaba',
    x: -4.4,
    y: 0,
    z: 2.75,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.45, 0.45],
  },
  {
    id: 'furn_int_dh_bench2',
    kind: 'tea_bench',
    districtId: 'highway_corridor',
    interiorId: 'highway_dhaba',
    x: 4.4,
    y: 0,
    z: 2.75,
    yaw: 0,
    seatHeight: 0.44,
    footHeight: 0,
    slotOffsetsX: [-0.45, 0.45],
  },
];

function computeSlotWorldPos(furn: SeatFurnitureDef, localX: number, localZ: number) {
  const cos = Math.cos(furn.yaw);
  const sin = Math.sin(furn.yaw);
  return {
    x: furn.x + localX * cos + localZ * sin,
    z: furn.z - localX * sin + localZ * cos,
  };
}

class SeatRegistry {
  readonly furniture: SeatFurnitureDef[] = [];
  readonly anchors: SeatAnchor[] = [];
  private anchorById = new Map<string, SeatAnchor>();
  private seatByOccupant = new Map<string, string>();
  private initialized = false;

  constructor() {
    this.initDefaults();
  }

  initDefaults() {
    if (this.initialized) return;
    this.initialized = true;
    for (const f of EXTERIOR_SEAT_FURNITURE) {
      this.registerFurniture(f);
    }
    for (const f of INTERIOR_SEAT_FURNITURE) {
      this.registerFurniture(f);
    }
  }

  registerFurniture(def: SeatFurnitureDef) {
    this.furniture.push(def);
    const { cx, cz } = worldToChunk(def.x, def.z);
    const ck = chunkKey(cx, cz);
    const localZ = def.slotOffsetZ ?? 0;

    def.slotOffsetsX.forEach((lx, idx) => {
      const id = `${def.id}_s${idx}`;
      if (this.anchorById.has(id)) return;
      const wp = computeSlotWorldPos(def, lx, localZ);
      const anchor: SeatAnchor = {
        id,
        furnitureId: def.id,
        kind: def.kind,
        districtId: def.districtId,
        chunkKey: ck,
        interiorId: def.interiorId,
        x: wp.x,
        y: def.y,
        seatHeight: def.seatHeight,
        footHeight: def.footHeight,
        z: wp.z,
        yaw: def.yaw,
        occupantId: null,
      };
      this.anchors.push(anchor);
      this.anchorById.set(id, anchor);
    });
  }

  resetOccupancy() {
    for (const a of this.anchors) {
      a.occupantId = null;
    }
    this.seatByOccupant.clear();
  }

  getAnchor(seatId: string): SeatAnchor | null {
    return this.anchorById.get(seatId) ?? null;
  }

  getSeatByOccupant(occupantId: string): SeatAnchor | null {
    const id = this.seatByOccupant.get(occupantId);
    if (!id) return null;
    return this.anchorById.get(id) ?? null;
  }

  claimSeat(seatId: string, occupantId: string): SeatAnchor | null {
    const target = this.anchorById.get(seatId);
    if (!target) return null;
    if (target.occupantId !== null && target.occupantId !== occupantId) {
      return null; // Already occupied — strictly prevent double occupancy
    }
    // Release any previous seat held by this occupant first
    const prevId = this.seatByOccupant.get(occupantId);
    if (prevId && prevId !== seatId) {
      this.releaseSeat(occupantId);
    }
    target.occupantId = occupantId;
    this.seatByOccupant.set(occupantId, seatId);
    return target;
  }

  releaseSeat(occupantId: string): boolean {
    const prevId = this.seatByOccupant.get(occupantId);
    if (!prevId) return false;
    const anchor = this.anchorById.get(prevId);
    if (anchor && anchor.occupantId === occupantId) {
      anchor.occupantId = null;
    }
    this.seatByOccupant.delete(occupantId);
    return true;
  }

  findNearestFreeSeat(
    x: number,
    z: number,
    maxDist = 14,
    options?: { districtId?: DistrictId; interiorId?: string; occupantId?: string },
  ): SeatAnchor | null {
    const maxDistSq = maxDist * maxDist;
    let best: SeatAnchor | null = null;
    let bestDistSq = maxDistSq;
    for (const a of this.anchors) {
      if (options?.interiorId) {
        if (a.interiorId !== options.interiorId) continue;
      } else if (a.interiorId) {
        continue; // Never seat exterior NPCs inside unloaded interiors
      }
      if (options?.districtId && a.districtId !== options.districtId) continue;
      if (a.occupantId !== null && a.occupantId !== options?.occupantId) continue;
      const dx = a.x - x;
      const dz = a.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = a;
      }
    }
    return best;
  }

  getExteriorFurnitureInRange(px: number, pz: number, radius = 95): SeatFurnitureDef[] {
    const rSq = radius * radius;
    const out: SeatFurnitureDef[] = [];
    for (const f of this.furniture) {
      if (f.interiorId) continue;
      const dx = f.x - px;
      const dz = f.z - pz;
      if (dx * dx + dz * dz <= rSq) {
        out.push(f);
      }
    }
    return out;
  }

  getStats(): SeatRegistryStats {
    const occupiedIds = new Set<string>();
    const districts = new Set<DistrictId>();
    let doubleOccupancyCount = 0;
    let invalidHeightCount = 0;
    let occupiedSeats = 0;

    for (const a of this.anchors) {
      districts.add(a.districtId);
      if (
        !Number.isFinite(a.x) ||
        !Number.isFinite(a.y) ||
        !Number.isFinite(a.z) ||
        a.seatHeight < 0.36 ||
        a.seatHeight > 0.56
      ) {
        invalidHeightCount++;
      }
      if (a.occupantId !== null) {
        occupiedSeats++;
        if (occupiedIds.has(a.occupantId)) {
          doubleOccupancyCount++;
        } else {
          occupiedIds.add(a.occupantId);
        }
      }
    }

    return {
      totalFurniture: this.furniture.length,
      totalSeats: this.anchors.length,
      occupiedSeats,
      freeSeats: this.anchors.length - occupiedSeats,
      doubleOccupancyCount,
      invalidHeightCount,
      districtsCovered: districts.size,
    };
  }

  validateInvariants(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const seenSeatIds = new Set<string>();
    const occupantToSeat = new Map<string, string>();

    for (const a of this.anchors) {
      if (seenSeatIds.has(a.id)) errors.push(`Duplicate seat id: ${a.id}`);
      seenSeatIds.add(a.id);

      if (!Number.isFinite(a.x) || !Number.isFinite(a.z) || !Number.isFinite(a.seatHeight)) {
        errors.push(`Non-finite coords on seat ${a.id}`);
      }
      if (a.seatHeight < 0.36 || a.seatHeight > 0.56) {
        errors.push(`Seat ${a.id} invalid surface height ${a.seatHeight}`);
      }
      if (a.occupantId !== null) {
        const existing = occupantToSeat.get(a.occupantId);
        if (existing) {
          errors.push(`Occupant ${a.occupantId} double-seated at ${existing} and ${a.id}`);
        } else {
          occupantToSeat.set(a.occupantId, a.id);
        }
        if (this.seatByOccupant.get(a.occupantId) !== a.id) {
          errors.push(`Desynced occupant index for ${a.occupantId} on ${a.id}`);
        }
      }
    }

    if (occupantToSeat.size !== this.seatByOccupant.size) {
      errors.push(
        `seatByOccupant size mismatch: map=${this.seatByOccupant.size} anchors=${occupantToSeat.size}`,
      );
    }

    return { valid: errors.length === 0, errors };
  }
}

export const seatRegistry = new SeatRegistry();
