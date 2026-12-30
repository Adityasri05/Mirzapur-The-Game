import type { ChunkLod, ChunkStats, DistrictId, WorldChunkData } from '../types/game';
import {
  WORLD_CONFIG,
  chunkKey,
  getDistrictAt,
  worldToChunk,
} from './worldConfig';
import { buildChunkData } from './chunkData';
import { worldSpatialGrid } from './spatialHash';

export interface LoadedChunkEntry {
  data: WorldChunkData;
  lod: Exclude<ChunkLod, 'unloaded'>;
}

export interface ChunkUpdateResult {
  changed: boolean;
  activeChunkKey: string;
  activeCx: number;
  activeCz: number;
  districtId: DistrictId;
  loaded: string[];
  unloaded: string[];
  detailEntered: string[];
  detailExited: string[];
  stats: ChunkStats;
}

/**
 * Pure TypeScript streaming controller for the 10 × 10 chunk grid.
 * Actually inserts/removes chunk colliders in worldSpatialGrid as chunks
 * enter/leave the `detail` ring and unloads chunks beyond `farRadius`.
 */
export class ChunkManager {
  private readonly activeLods = new Map<string, Exclude<ChunkLod, 'unloaded'>>();
  private readonly detailColliderIds = new Map<string, string[]>();
  private currentCx = 0;
  private currentCz = 0;
  private currentDistrict: DistrictId = 'main_chowk';
  private version = 0;
  private streamedColliderCount = 0;
  private initialized = false;

  private computeTargetLod(cx: number, cz: number, playerCx: number, playerCz: number): ChunkLod {
    const dist = Math.max(Math.abs(cx - playerCx), Math.abs(cz - playerCz));
    if (dist <= WORLD_CONFIG.detailRadius) return 'detail';
    if (dist <= WORLD_CONFIG.midRadius) return 'mid';
    if (dist <= WORLD_CONFIG.farRadius) return 'far';
    return 'unloaded';
  }

  update(playerX: number, playerZ: number): ChunkUpdateResult {
    const actual = worldToChunk(playerX, playerZ);
    // Many streets follow a tile boundary. Keep the existing rings while
    // weaving across that line so the same blocks aren't rebuilt every 200ms.
    const size = WORLD_CONFIG.chunkSize;
    const within = (v:number,cell:number) => this.initialized && v >= cell*size-6 && v < (cell+1)*size+6;
    const playerCx = within(playerX,this.currentCx) ? this.currentCx : actual.cx;
    const playerCz = within(playerZ,this.currentCz) ? this.currentCz : actual.cz;
    const activeKey = chunkKey(playerCx, playerCz);
    const districtId = getDistrictAt(playerX, playerZ);

    const loaded: string[] = [];
    const unloaded: string[] = [];
    const detailEntered: string[] = [];
    const detailExited: string[] = [];

    const needsRecompute =
      !this.initialized || playerCx !== this.currentCx || playerCz !== this.currentCz;

    if (needsRecompute) {
      this.initialized = true;
      this.currentCx = playerCx;
      this.currentCz = playerCz;

      const nextLods = new Map<string, Exclude<ChunkLod, 'unloaded'>>();

      for (let cx = WORLD_CONFIG.chunkMinIndex; cx <= WORLD_CONFIG.chunkMaxIndex; cx++) {
        for (let cz = WORLD_CONFIG.chunkMinIndex; cz <= WORLD_CONFIG.chunkMaxIndex; cz++) {
          const lod = this.computeTargetLod(cx, cz, playerCx, playerCz);
          const key = chunkKey(cx, cz);
          if (lod !== 'unloaded') {
            nextLods.set(key, lod);
          }
        }
      }

      // Unload or downgrade chunks leaving old rings
      for (const [key, prevLod] of this.activeLods.entries()) {
        const nextLod = nextLods.get(key) ?? 'unloaded';
        if (prevLod === 'detail' && nextLod !== 'detail') {
          const ids = this.detailColliderIds.get(key);
          if (ids && ids.length > 0) {
            worldSpatialGrid.removeMany(ids);
            this.streamedColliderCount = Math.max(0, this.streamedColliderCount - ids.length);
            this.detailColliderIds.delete(key);
          }
          detailExited.push(key);
        }
        if (nextLod === 'unloaded') {
          unloaded.push(key);
        }
      }

      // Load or upgrade chunks entering new rings
      for (const [key, nextLod] of nextLods.entries()) {
        const prevLod = this.activeLods.get(key) ?? 'unloaded';
        if (prevLod === 'unloaded') {
          loaded.push(key);
        }
        if (nextLod === 'detail' && prevLod !== 'detail') {
          const [cxStr, czStr] = key.split(',');
          const data = buildChunkData(Number(cxStr), Number(czStr));
          if (data.colliders.length > 0) {
            worldSpatialGrid.bulkInsert(data.colliders);
            this.detailColliderIds.set(
              key,
              data.colliders.map((c) => c.id),
            );
            this.streamedColliderCount += data.colliders.length;
          }
          detailEntered.push(key);
        }
      }

      this.activeLods.clear();
      for (const [k, v] of nextLods.entries()) {
        this.activeLods.set(k, v);
      }

      this.version += 1;
    }

    this.currentDistrict = districtId;

    return {
      changed: needsRecompute,
      activeChunkKey: activeKey,
      activeCx: playerCx,
      activeCz: playerCz,
      districtId,
      loaded,
      unloaded,
      detailEntered,
      detailExited,
      stats: this.getStats(),
    };
  }

  getLoadedChunks(): LoadedChunkEntry[] {
    const out: LoadedChunkEntry[] = [];
    for (const [key, lod] of this.activeLods.entries()) {
      const [cxStr, czStr] = key.split(',');
      out.push({
        data: buildChunkData(Number(cxStr), Number(czStr)),
        lod,
      });
    }
    return out;
  }

  getLodForChunk(key: string): ChunkLod {
    return this.activeLods.get(key) ?? 'unloaded';
  }

  getVersion(): number {
    return this.version;
  }

  getStats(): ChunkStats {
    let detailCount = 0;
    let midCount = 0;
    let farCount = 0;
    for (const lod of this.activeLods.values()) {
      if (lod === 'detail') detailCount++;
      else if (lod === 'mid') midCount++;
      else if (lod === 'far') farCount++;
    }
    return {
      activeChunkKey: chunkKey(this.currentCx, this.currentCz),
      activeCx: this.currentCx,
      activeCz: this.currentCz,
      districtId: this.currentDistrict,
      detailCount,
      midCount,
      farCount,
      loadedTotal: this.activeLods.size,
      totalChunks: WORLD_CONFIG.totalChunks,
      spatialColliderCount: worldSpatialGrid.size,
      streamedColliderCount: this.streamedColliderCount,
    };
  }

  reset(): void {
    // Remove all streamed chunk colliders cleanly while preserving town-core colliders
    for (const ids of this.detailColliderIds.values()) {
      worldSpatialGrid.removeMany(ids);
    }
    this.detailColliderIds.clear();
    this.activeLods.clear();
    this.streamedColliderCount = 0;
    this.currentCx = 0;
    this.currentCz = 0;
    this.currentDistrict = 'main_chowk';
    this.initialized = false;
    this.version += 1;
  }
}

export const chunkManager = new ChunkManager();
