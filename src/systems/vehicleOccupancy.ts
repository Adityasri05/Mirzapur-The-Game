import type { NpcAppearance, OutfitStyle, VehicleCategory } from '../types/game';

/**
 * Pure descriptor for any visible driver or rider seated inside a VehicleMesh.
 * Used by ambient traffic, police pursuit units, and the player-driven vehicle.
 */
export interface VehicleDriverDescriptor {
  id: string;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  outfitStyle: OutfitStyle;
  accentColor?: string;
  appearance?: NpcAppearance;
  isPolice?: boolean;
}

const SKIN_TONES = ['#b8835b', '#c69168', '#a56f49', '#cfa07a', '#96613e', '#d5a882'];
const HAIR_TONES = ['#1a1715', '#211c19', '#2b2420', '#161413', '#36322f'];
const CIV_SHIRTS = [
  '#d9cbb1',
  '#5d7487',
  '#7a4d3b',
  '#4e6b54',
  '#8c6a3b',
  '#5e5468',
  '#b86246',
  '#3e5a6b',
  '#8a8275',
  '#634b3c',
];
const CIV_PANTS = ['#2c3035', '#3b3732', '#262d36', '#4a4136', '#2e2a28'];
const COMM_SHIRTS = ['#4f6573', '#6b5a47', '#3f5a4a', '#785a43', '#4d535c'];
const HEADGEAR_CYCLE: Array<'none' | 'cap' | 'gamcha' | 'turban' | 'helmet'> = [
  'none',
  'none',
  'cap',
  'gamcha',
  'none',
  'turban',
];

function hashSeed(seed: number | string): number {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates a deterministic, realistic regional Indian driver profile.
 * Ensures zero duplicate runtime allocations and distinct looks per vehicle.
 */
export function pickDriverAppearance(
  seed: number | string,
  category: VehicleCategory,
  options?: { isPolice?: boolean; id?: string },
): VehicleDriverDescriptor {
  const h = hashSeed(seed);
  const skinColor = SKIN_TONES[h % SKIN_TONES.length];
  const hairColor = HAIR_TONES[(h >> 3) % HAIR_TONES.length];
  const isTwoWheeler = category === 'motorcycle' || category === 'scooter';
  const isCommercial = category === 'auto' || category === 'truck' || category === 'pickup';

  if (options?.isPolice) {
    return {
      id: options.id ?? `drv_police_${h}`,
      shirtColor: '#bfa472',
      pantsColor: '#a3895a',
      skinColor,
      hairColor,
      outfitStyle: 'uniform',
      accentColor: '#7a251d',
      isPolice: true,
      appearance: {
        gender: 'male',
        ageGroup: 'adult',
        heightScale: 1.0,
        widthScale: 1.03,
        hairStyle: 'short_crop',
        headgear: 'cap',
        facialHair: (h & 1) === 0 ? 'mustache' : 'none',
        footwear: 'boots',
      },
    };
  }

  // Occasional female commuters on scooters, sedans, and SUVs
  const isFemale = !isCommercial && category !== 'motorcycle' && (h % 5 === 0);
  const shirtPalette = isCommercial ? COMM_SHIRTS : CIV_SHIRTS;
  const shirtColor = shirtPalette[(h >> 5) % shirtPalette.length];
  const pantsColor = CIV_PANTS[(h >> 7) % CIV_PANTS.length];
  const outfitStyle: VehicleDriverDescriptor['outfitStyle'] = isFemale
    ? (h & 4) === 0
      ? 'salwar_kurta'
      : 'shirt'
    : isCommercial
      ? (h & 2) === 0
        ? 'shirt'
        : 'kurta'
      : (['shirt', 'kurta', 'vest', 'jacket'] as const)[(h >> 9) % 4];

  let headgear: NpcAppearance['headgear'] = isFemale
    ? 'none'
    : HEADGEAR_CYCLE[(h >> 11) % HEADGEAR_CYCLE.length];
  if (isTwoWheeler && (h % 3 !== 0)) {
    headgear = 'helmet';
  } else if (category === 'truck' && (h % 4 === 0)) {
    headgear = 'gamcha';
  }

  const hairStyle = isFemale
    ? (h & 2) === 0
      ? 'female_bun'
      : 'female_braid'
    : (['short_crop', 'parted_neat', 'swept_back', 'receding_senior'] as const)[(h >> 6) % 4];

  return {
    id: options?.id ?? `drv_${category}_${h}`,
    shirtColor,
    pantsColor,
    skinColor,
    hairColor,
    outfitStyle,
    accentColor: category === 'auto' ? '#2c7d4b' : '#b8863e',
    isPolice: false,
    appearance: {
      gender: isFemale ? 'female' : 'male',
      ageGroup: !isFemale && (h >> 6) % 4 === 3 ? 'senior' : 'adult',
      heightScale: (isFemale ? 0.93 : 0.97) + ((h % 8) * 0.01),
      widthScale: (isFemale ? 0.93 : 0.96) + (((h >> 2) % 8) * 0.012),
      hairStyle,
      headgear,
      facialHair: isFemale ? 'none' : (h % 3) === 0 ? 'mustache' : (h % 5) === 0 ? 'beard' : 'none',
      hasGlasses: (h % 7) === 0,
      footwear: outfitStyle === 'kurta' || outfitStyle === 'salwar_kurta' ? 'sandals' : 'shoes',
    },
  };
}

/**
 * Core driver-occupancy invariant: no AI/ambient/police vehicle may move without a valid driver.
 */
export function canVehicleMove(driver: VehicleDriverDescriptor | null | undefined): boolean {
  return Boolean(driver && driver.id);
}
