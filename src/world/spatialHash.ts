import type { BuildingCollider } from '../types/game';
import { WORLD_CONFIG } from './worldConfig';

/**
 * Spatial hash grid providing O(1) average-case point queries, AABB queries,
 * and segment-vs-AABB camera anti-clipping raycasts across hundreds of colliders.
 */
export class SpatialHashGrid {
  private readonly cellSize: number;
  private readonly cells = new Map<string, Set<BuildingCollider>>();
  private readonly entries = new Map<string, { collider: BuildingCollider; cellKeys: string[] }>();

  constructor(cellSize = WORLD_CONFIG.spatialCellSize) {
    this.cellSize = cellSize;
  }

  private cellCoord(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  private key(ix: number, iz: number): string {
    return `${ix}:${iz}`;
  }

  private getCellKeysForBounds(minX: number, minZ: number, maxX: number, maxZ: number): string[] {
    const x0 = this.cellCoord(minX);
    const x1 = this.cellCoord(maxX);
    const z0 = this.cellCoord(minZ);
    const z1 = this.cellCoord(maxZ);
    const keys: string[] = [];
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        keys.push(this.key(ix, iz));
      }
    }
    return keys;
  }

  insert(collider: BuildingCollider): void {
    if (this.entries.has(collider.id)) {
      this.remove(collider.id);
    }
    const hw = collider.width * 0.5;
    const hd = collider.depth * 0.5;
    const cellKeys = this.getCellKeysForBounds(
      collider.x - hw,
      collider.z - hd,
      collider.x + hw,
      collider.z + hd,
    );
    for (let i = 0; i < cellKeys.length; i++) {
      const ck = cellKeys[i];
      let bucket = this.cells.get(ck);
      if (!bucket) {
        bucket = new Set();
        this.cells.set(ck, bucket);
      }
      bucket.add(collider);
    }
    this.entries.set(collider.id, { collider, cellKeys });
  }

  bulkInsert(colliders: BuildingCollider[]): void {
    for (let i = 0; i < colliders.length; i++) {
      this.insert(colliders[i]);
    }
  }

  remove(id: string): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    for (let i = 0; i < entry.cellKeys.length; i++) {
      const ck = entry.cellKeys[i];
      const bucket = this.cells.get(ck);
      if (bucket) {
        bucket.delete(entry.collider);
        if (bucket.size === 0) {
          this.cells.delete(ck);
        }
      }
    }
    this.entries.delete(id);
    return true;
  }

  removeMany(ids: string[]): void {
    for (let i = 0; i < ids.length; i++) {
      this.remove(ids[i]);
    }
  }

  clear(): void {
    this.cells.clear();
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }

  get cellCount(): number {
    return this.cells.size;
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  queryAABB(minX: number, minZ: number, maxX: number, maxZ: number): BuildingCollider[] {
    const x0 = this.cellCoord(minX);
    const x1 = this.cellCoord(maxX);
    const z0 = this.cellCoord(minZ);
    const z1 = this.cellCoord(maxZ);
    const seen = new Set<string>();
    const results: BuildingCollider[] = [];

    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const bucket = this.cells.get(this.key(ix, iz));
        if (!bucket) continue;
        for (const b of bucket) {
          if (seen.has(b.id)) continue;
          seen.add(b.id);
          results.push(b);
        }
      }
    }
    return results;
  }

  queryPoint(x: number, z: number, margin = 0.6): boolean {
    const minX = x - margin;
    const maxX = x + margin;
    const minZ = z - margin;
    const maxZ = z + margin;
    const x0 = this.cellCoord(minX);
    const x1 = this.cellCoord(maxX);
    const z0 = this.cellCoord(minZ);
    const z1 = this.cellCoord(maxZ);

    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const bucket = this.cells.get(this.key(ix, iz));
        if (!bucket) continue;
        for (const b of bucket) {
          if (
            x >= b.x - b.width * 0.5 - margin &&
            x <= b.x + b.width * 0.5 + margin &&
            z >= b.z - b.depth * 0.5 - margin &&
            z <= b.z + b.depth * 0.5 + margin
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /**
   * Fast ray-vs-AABB intersection over only the spatial cells overlapped by the segment.
   * Returns closest fraction t in [0, 1] along start -> end.
   */
  raycastSegment(
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endY: number,
    endZ: number,
    margin = 0.45,
  ): number {
    const candidates = this.queryAABB(
      Math.min(startX, endX) - margin,
      Math.min(startZ, endZ) - margin,
      Math.max(startX, endX) + margin,
      Math.max(startZ, endZ) + margin,
    );

    const dx = endX - startX;
    const dy = endY - startY;
    const dz = endZ - startZ;
    let closestT = 1.0;

    for (let i = 0; i < candidates.length; i++) {
      const b = candidates[i];
      const minX = b.x - b.width * 0.5 - margin;
      const maxX = b.x + b.width * 0.5 + margin;
      const minY = -0.5;
      const maxY = b.height + margin;
      const minZ = b.z - b.depth * 0.5 - margin;
      const maxZ = b.z + b.depth * 0.5 + margin;

      let tmin = 0;
      let tmax = closestT;

      if (Math.abs(dx) < 1e-6) {
        if (startX < minX || startX > maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (minX - startX) * inv;
        let t2 = (maxX - startX) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dy) < 1e-6) {
        if (startY < minY || startY > maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (minY - startY) * inv;
        let t2 = (maxY - startY) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dz) < 1e-6) {
        if (startZ < minZ || startZ > maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (minZ - startZ) * inv;
        let t2 = (maxZ - startZ) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin > 0 && tmin < closestT) {
        closestT = tmin;
      }
    }

    return closestT;
  }
}

export const worldSpatialGrid = new SpatialHashGrid();
