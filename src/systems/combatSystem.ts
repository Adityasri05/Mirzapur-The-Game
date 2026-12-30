import type { WeaponId, WeaponLoadoutSaveState, WeaponSlotState } from '../types/game';
import {
  WEAPON_ORDER,
  WEAPON_SPECS,
  createInitialWeaponSlots,
  effectiveWeaponDamage,
  hydrateWeaponLoadout,
} from '../data/weapons';
import { worldSpatialGrid } from '../world/spatialHash';
import { liveWorld } from './liveWorld';

/**
 * Pure TypeScript Player Combat System (Milestone 4).
 * Handles melee arcs, firearm raycasts occluded by buildings, blocking, dodging
 * with i-frames, stamina, ammo/reloads, weapon condition wear, and combo feedback.
 */

export interface CombatTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  visible: boolean;
  defeated: boolean;
}

export interface AttackOutcome {
  performed: boolean;
  reason?: 'cooldown' | 'reloading' | 'empty' | 'no_stamina';
  weaponId: WeaponId;
  hitIds: string[];
  damageDealt: number;
  hitPoint?: { x: number; y: number; z: number };
  rayEnd?: { x: number; y: number; z: number };
  noiseRadius: number;
  isFirearm: boolean;
  comboStep: number;
}

export interface PlayerHitResult {
  evaded: boolean;
  blocked: boolean;
  damageApplied: number;
  knockbackX: number;
  knockbackZ: number;
}

export class CombatSystemEngine {
  equippedId: WeaponId = 'fists';
  slots: Record<WeaponId, WeaponSlotState> = createInitialWeaponSlots();

  stamina = 100;
  readonly maxStamina = 100;
  blocking = false;
  dodging = false;
  dodgeTimer = 0;
  dodgeCooldown = 0;
  attackCooldown = 0;
  reloadTimer = 0;
  reloadingWeaponId: WeaponId | null = null;
  comboStep = 0;
  comboResetTimer = 0;
  hitFlashTimer = 0;
  shotsFired = 0;
  hitsLanded = 0;

  reset(): void {
    this.equippedId = 'fists';
    this.slots = createInitialWeaponSlots();
    this.stamina = 100;
    this.blocking = false;
    this.dodging = false;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.attackCooldown = 0;
    this.reloadTimer = 0;
    this.reloadingWeaponId = null;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.hitFlashTimer = 0;
    this.shotsFired = 0;
    this.hitsLanded = 0;
    this.syncLive();
  }

  getEquippedSlot(): WeaponSlotState {
    return this.slots[this.equippedId];
  }

  switchWeapon(id: WeaponId): boolean {
    if (!WEAPON_SPECS[id] || this.equippedId === id) return false;
    this.equippedId = id;
    this.reloadTimer = 0;
    this.reloadingWeaponId = null;
    this.comboStep = 0;
    this.syncLive();
    return true;
  }

  cycleWeapon(delta: 1 | -1): WeaponId {
    const idx = WEAPON_ORDER.indexOf(this.equippedId);
    const next = (idx + delta + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(WEAPON_ORDER[next]);
    return this.equippedId;
  }

  setBlocking(active: boolean): void {
    this.blocking = active && !this.dodging;
    this.syncLive();
  }

  triggerDodge(): { started: boolean } {
    if (this.dodging || this.dodgeCooldown > 0 || this.stamina < 22) {
      return { started: false };
    }
    this.stamina = Math.max(0, this.stamina - 22);
    this.dodging = true;
    this.blocking = false;
    this.dodgeTimer = 0.36;
    this.dodgeCooldown = 0.72;
    this.syncLive();
    return { started: true };
  }

  startReload(): boolean {
    const spec = WEAPON_SPECS[this.equippedId];
    const slot = this.slots[this.equippedId];
    if (spec.category !== 'firearm') return false;
    if (this.reloadingWeaponId) return false;
    if (slot.ammoInMag >= spec.magSize || slot.reserveAmmo <= 0) return false;
    this.reloadTimer = spec.reloadSec;
    this.reloadingWeaponId = this.equippedId;
    this.syncLive();
    return true;
  }

  refillAllAmmo(): void {
    this.slots.country_pistol.ammoInMag = WEAPON_SPECS.country_pistol.magSize;
    this.slots.country_pistol.reserveAmmo = 12;
    this.slots.revolver.ammoInMag = WEAPON_SPECS.revolver.magSize;
    this.slots.revolver.reserveAmmo = 30;
    for (const id of WEAPON_ORDER) {
      this.slots[id].condition = WEAPON_SPECS[id].maxCondition;
    }
    this.syncLive();
  }

  performAttack(
    originX: number,
    originY: number,
    originZ: number,
    yaw: number,
    targets: CombatTarget[],
  ): AttackOutcome {
    const spec = WEAPON_SPECS[this.equippedId];
    const slot = this.slots[this.equippedId];

    if (this.reloadingWeaponId) {
      return {
        performed: false,
        reason: 'reloading',
        weaponId: this.equippedId,
        hitIds: [],
        damageDealt: 0,
        noiseRadius: 0,
        isFirearm: spec.category === 'firearm',
        comboStep: this.comboStep,
      };
    }

    if (this.attackCooldown > 0) {
      return {
        performed: false,
        reason: 'cooldown',
        weaponId: this.equippedId,
        hitIds: [],
        damageDealt: 0,
        noiseRadius: 0,
        isFirearm: spec.category === 'firearm',
        comboStep: this.comboStep,
      };
    }

    if (spec.category === 'melee' && this.stamina < spec.staminaCost) {
      return {
        performed: false,
        reason: 'no_stamina',
        weaponId: this.equippedId,
        hitIds: [],
        damageDealt: 0,
        noiseRadius: 0,
        isFirearm: false,
        comboStep: this.comboStep,
      };
    }

    if (spec.category === 'firearm' && slot.ammoInMag <= 0) {
      this.startReload();
      return {
        performed: false,
        reason: 'empty',
        weaponId: this.equippedId,
        hitIds: [],
        damageDealt: 0,
        noiseRadius: 0,
        isFirearm: true,
        comboStep: this.comboStep,
      };
    }

    // Consume stamina / ammo / condition
    this.stamina = Math.max(0, this.stamina - spec.staminaCost);
    this.attackCooldown = spec.cooldown;
    if (spec.wearPerUse > 0) {
      slot.condition = Math.max(10, Math.round((slot.condition - spec.wearPerUse) * 10) / 10);
    }

    // Advance melee combo
    if (spec.category === 'melee') {
      this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
      this.comboResetTimer = 1.25;
    } else {
      slot.ammoInMag -= 1;
      this.shotsFired += 1;
      this.comboStep = 0;
    }

    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const comboMult = spec.category === 'melee' ? (this.comboStep === 3 ? 1.35 : this.comboStep === 2 ? 1.15 : 1.0) : 1.0;
    const baseDmg = Math.round(effectiveWeaponDamage(spec, slot.condition) * comboMult);
    const hitIds: string[] = [];
    let hitPoint: { x: number; y: number; z: number } | undefined;
    let rayEnd: { x: number; y: number; z: number } | undefined;

    if (spec.category === 'melee') {
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.visible || t.defeated) continue;
        const dx = t.x - originX;
        const dz = t.z - originZ;
        const dist = Math.hypot(dx, dz);
        if (dist > spec.range) continue;
        const dot = dist > 0.001 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot >= 0.35 || dist < 1.2) {
          hitIds.push(t.id);
          hitPoint = { x: t.x, y: originY + 1.15, z: t.z };
        }
      }
    } else {
      // Firearm raycast occluded by spatial hash buildings
      const maxX = originX + fwdX * spec.range;
      const maxZ = originZ + fwdZ * spec.range;
      const wallFrac = worldSpatialGrid.raycastSegment(
        originX,
        originY + 1.25,
        originZ,
        maxX,
        originY + 1.25,
        maxZ,
        0.1,
      );
      const maxDist = spec.range * Math.max(0.05, wallFrac);
      rayEnd = { x: originX + fwdX * maxDist, y: originY + 1.25, z: originZ + fwdZ * maxDist };

      let bestAlong = maxDist;
      let bestTarget: CombatTarget | null = null;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.visible || t.defeated) continue;
        const dx = t.x - originX;
        const dz = t.z - originZ;
        const along = dx * fwdX + dz * fwdZ;
        if (along < 0.4 || along > bestAlong) continue;
        const lateral = Math.abs(dx * -fwdZ + dz * fwdX);
        if (lateral <= 0.72) {
          bestAlong = along;
          bestTarget = t;
        }
      }

      if (bestTarget) {
        hitIds.push(bestTarget.id);
        hitPoint = { x: bestTarget.x, y: originY + 1.25, z: bestTarget.z };
        rayEnd = hitPoint;
      }
    }

    if (hitIds.length > 0) this.hitsLanded += hitIds.length;
    this.syncLive();

    return {
      performed: true,
      weaponId: this.equippedId,
      hitIds,
      damageDealt: hitIds.length > 0 ? baseDmg : 0,
      hitPoint,
      rayEnd,
      noiseRadius: spec.noiseRadius,
      isFirearm: spec.category === 'firearm',
      comboStep: this.comboStep,
    };
  }

  applyEnemyAttackToPlayer(
    rawDamage: number,
    attackerX: number,
    attackerZ: number,
    playerX: number,
    playerZ: number,
  ): PlayerHitResult {
    const dx = playerX - attackerX;
    const dz = playerZ - attackerZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;

    if (this.dodging) {
      return { evaded: true, blocked: false, damageApplied: 0, knockbackX: 0, knockbackZ: 0 };
    }

    if (this.blocking) {
      const reduced = Math.max(1, Math.round(rawDamage * 0.32));
      this.stamina = Math.max(0, this.stamina - 8);
      this.hitFlashTimer = 0.14;
      this.syncLive();
      return {
        evaded: false,
        blocked: true,
        damageApplied: reduced,
        knockbackX: nx * 1.4,
        knockbackZ: nz * 1.4,
      };
    }

    this.hitFlashTimer = 0.24;
    this.syncLive();
    return {
      evaded: false,
      blocked: false,
      damageApplied: Math.max(1, Math.round(rawDamage)),
      knockbackX: nx * 3.8,
      knockbackZ: nz * 3.8,
    };
  }

  step(rawDt: number): { reloadCompleted: WeaponId | null } {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    let reloadCompleted: WeaponId | null = null;

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (this.dodging) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      if (this.dodgeTimer <= 0) this.dodging = false;
    }

    if (this.reloadingWeaponId) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      if (this.reloadTimer <= 0) {
        const wid = this.reloadingWeaponId;
        const spec = WEAPON_SPECS[wid];
        const slot = this.slots[wid];
        const need = spec.magSize - slot.ammoInMag;
        const load = Math.min(need, slot.reserveAmmo);
        slot.ammoInMag += load;
        slot.reserveAmmo -= load;
        reloadCompleted = wid;
        this.reloadingWeaponId = null;
      }
    }

    // Regenerate stamina slower while blocking
    const regenRate = this.blocking ? 6.5 : 22;
    this.stamina = Math.min(this.maxStamina, this.stamina + regenRate * dt);
    this.syncLive();
    return { reloadCompleted };
  }

  toSaveState(): WeaponLoadoutSaveState {
    return {
      equippedId: this.equippedId,
      slots: {
        fists: { ...this.slots.fists },
        iron_rod: { ...this.slots.iron_rod },
        lathi: { ...this.slots.lathi },
        country_pistol: { ...this.slots.country_pistol },
        revolver: { ...this.slots.revolver },
      },
    };
  }

  loadSaveState(saved?: WeaponLoadoutSaveState): void {
    const hydrated = hydrateWeaponLoadout(saved);
    this.equippedId = hydrated.equippedId;
    this.slots = hydrated.slots;
    this.reloadTimer = 0;
    this.reloadingWeaponId = null;
    this.syncLive();
  }

  syncLive(): void {
    const slot = this.slots[this.equippedId];
    const spec = WEAPON_SPECS[this.equippedId];
    liveWorld.combatStats.equippedWeaponId = this.equippedId;
    liveWorld.combatStats.ammoInMag = slot.ammoInMag;
    liveWorld.combatStats.reserveAmmo = slot.reserveAmmo;
    liveWorld.combatStats.condition = Math.round(slot.condition);
    liveWorld.combatStats.stamina = Math.round(this.stamina);
    liveWorld.combatStats.blocking = this.blocking;
    liveWorld.combatStats.dodging = this.dodging;
    liveWorld.combatStats.reloading = Boolean(this.reloadingWeaponId);
    liveWorld.combatStats.reloadProgress =
      this.reloadingWeaponId && spec.reloadSec > 0
        ? Math.max(0, Math.min(1, 1 - this.reloadTimer / spec.reloadSec))
        : 0;
    liveWorld.combatStats.shotsFired = this.shotsFired;
    liveWorld.combatStats.hitsLanded = this.hitsLanded;
  }
}

export const combatSystem = new CombatSystemEngine();
