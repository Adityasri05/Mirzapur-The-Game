import type { WeaponId, WeaponLoadoutSaveState, WeaponSlotState, WeaponSpec } from '../types/game';

/**
 * Weapon catalog for Mirzapur Milestone 4 Combat System.
 * Balanced across non-lethal melee brawling, police lathis, and loud firearms.
 */
export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  fists: {
    id: 'fists',
    name: 'Unarmed Strikes',
    shortName: 'FISTS',
    category: 'melee',
    damage: 14,
    range: 2.35,
    cooldown: 0.42,
    staminaCost: 8,
    knockback: 3.4,
    magSize: 0,
    reloadSec: 0,
    maxCondition: 100,
    wearPerUse: 0,
    noiseRadius: 7,
    isLethal: false,
    color: '#d4a684',
  },
  iron_rod: {
    id: 'iron_rod',
    name: 'Iron Sariya Rod',
    shortName: 'ROD',
    category: 'melee',
    damage: 28,
    range: 2.85,
    cooldown: 0.58,
    staminaCost: 14,
    knockback: 5.6,
    magSize: 0,
    reloadSec: 0,
    maxCondition: 100,
    wearPerUse: 2.5,
    noiseRadius: 12,
    isLethal: true,
    color: '#5c6268',
  },
  lathi: {
    id: 'lathi',
    name: 'Bamboo Lathi',
    shortName: 'LATHI',
    category: 'melee',
    damage: 22,
    range: 3.2,
    cooldown: 0.52,
    staminaCost: 11,
    knockback: 6.4,
    magSize: 0,
    reloadSec: 0,
    maxCondition: 100,
    wearPerUse: 2.0,
    noiseRadius: 10,
    isLethal: false,
    color: '#a8874c',
  },
  country_pistol: {
    id: 'country_pistol',
    name: 'Deshi Katta',
    shortName: 'KATTA',
    category: 'firearm',
    damage: 54,
    range: 28,
    cooldown: 0.85,
    staminaCost: 6,
    knockback: 6.2,
    magSize: 1,
    reloadSec: 1.55,
    maxCondition: 100,
    wearPerUse: 6.5,
    noiseRadius: 56,
    isLethal: true,
    color: '#2e2b29',
  },
  revolver: {
    id: 'revolver',
    name: 'Service Revolver',
    shortName: 'REVOLVER',
    category: 'firearm',
    damage: 42,
    range: 38,
    cooldown: 0.48,
    staminaCost: 4,
    knockback: 4.5,
    magSize: 6,
    reloadSec: 1.9,
    maxCondition: 100,
    wearPerUse: 2.2,
    noiseRadius: 62,
    isLethal: true,
    color: '#474c52',
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'fists',
  'iron_rod',
  'lathi',
  'country_pistol',
  'revolver',
];

export function effectiveWeaponDamage(spec: WeaponSpec, condition: number): number {
  const norm = Math.max(0, Math.min(1, condition / Math.max(1, spec.maxCondition)));
  const scale = spec.id === 'fists' ? 1.0 : 0.55 + norm * 0.45;
  return Math.round(spec.damage * scale);
}

export function createInitialWeaponSlots(): Record<WeaponId, WeaponSlotState> {
  return {
    fists: { id: 'fists', ammoInMag: 0, reserveAmmo: 0, condition: 100 },
    iron_rod: { id: 'iron_rod', ammoInMag: 0, reserveAmmo: 0, condition: 100 },
    lathi: { id: 'lathi', ammoInMag: 0, reserveAmmo: 0, condition: 100 },
    country_pistol: { id: 'country_pistol', ammoInMag: 1, reserveAmmo: 10, condition: 100 },
    revolver: { id: 'revolver', ammoInMag: 6, reserveAmmo: 24, condition: 100 },
  };
}

export function hydrateWeaponLoadout(
  saved?: WeaponLoadoutSaveState,
): { equippedId: WeaponId; slots: Record<WeaponId, WeaponSlotState> } {
  const base = createInitialWeaponSlots();
  if (!saved) return { equippedId: 'fists', slots: base };

  for (const id of WEAPON_ORDER) {
    const ov = saved.slots?.[id];
    if (!ov) continue;
    const spec = WEAPON_SPECS[id];
    base[id] = {
      id,
      ammoInMag:
        spec.category === 'firearm'
          ? Math.max(0, Math.min(spec.magSize, Math.floor(ov.ammoInMag)))
          : 0,
      reserveAmmo:
        spec.category === 'firearm'
          ? Math.max(0, Math.min(240, Math.floor(ov.reserveAmmo)))
          : 0,
      condition: Math.max(10, Math.min(spec.maxCondition, Number(ov.condition) || spec.maxCondition)),
    };
  }

  const equippedId = WEAPON_ORDER.includes(saved.equippedId) ? saved.equippedId : 'fists';
  return { equippedId, slots: base };
}
