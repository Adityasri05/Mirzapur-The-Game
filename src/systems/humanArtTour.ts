import { useSyncExternalStore } from 'react';
import type { CharacterAnimMode } from './characterPose';
import type { NpcAppearance, OutfitStyle, VehicleCategory } from '../types/game';

export type HumanTourView =
  | 'run' | 'talk' | 'mount' | 'dismount' | 'stand_up'
  | 'face'
  | 'front'
  | 'side_back'
  | 'walk'
  | 'sit'
  | 'action'
  | 'vehicle_ik';

export interface HumanTourCastMember {
  id: string;
  label: string;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  accentColor: string;
  outfitStyle: OutfitStyle;
  appearance: NpcAppearance;
}

export const HUMAN_TOUR_CAST: HumanTourCastMember[] = [
  {
    id: 'tour_player',
    label: 'Guddu (Player)',
    shirtColor: '#e8e0cf',
    pantsColor: '#364152',
    skinColor: '#b77f59',
    hairColor: '#1b1614',
    accentColor: '#c8372d',
    outfitStyle: 'shirt',
    appearance: {
      gender: 'male',
      ageGroup: 'young',
      heightScale: 1.02,
      widthScale: 1.04,
      hairStyle: 'swept_back',
      facialHair: 'none',
      footwear: 'shoes',
    },
  },
  {
    id: 'tour_woman_sari',
    label: 'Renu (Sari)',
    shirtColor: '#4e756d',
    pantsColor: '#2f3d3b',
    skinColor: '#c48f69',
    hairColor: '#1c1614',
    accentColor: '#c9a04e',
    outfitStyle: 'sari',
    appearance: {
      gender: 'female',
      ageGroup: 'adult',
      heightScale: 0.94,
      widthScale: 0.94,
      hairStyle: 'female_bun',
      scarfColor: '#d9c38c',
      footwear: 'sandals',
    },
  },
  {
    id: 'tour_student_salwar',
    label: 'Golu (Salwar)',
    shirtColor: '#4c7a6e',
    pantsColor: '#2e3440',
    skinColor: '#c99770',
    hairColor: '#1d1714',
    accentColor: '#e0b84c',
    outfitStyle: 'salwar_kurta',
    appearance: {
      gender: 'female',
      ageGroup: 'young',
      heightScale: 0.94,
      widthScale: 0.92,
      hairStyle: 'female_braid',
      hasGlasses: true,
      scarfColor: '#c85a3a',
      footwear: 'sandals',
    },
  },
  {
    id: 'tour_constable',
    label: 'Verma (Police)',
    shirtColor: '#bfa472',
    pantsColor: '#a3895a',
    skinColor: '#ab7650',
    hairColor: '#1e1916',
    accentColor: '#7a251d',
    outfitStyle: 'uniform',
    appearance: {
      gender: 'male',
      ageGroup: 'adult',
      heightScale: 1.0,
      widthScale: 1.03,
      hairStyle: 'short_crop',
      headgear: 'cap',
      facialHair: 'mustache',
      footwear: 'boots',
    },
  },
  {
    id: 'tour_elder',
    label: 'Masterji (Kurta)',
    shirtColor: '#f0e7d5',
    pantsColor: '#ddd3be',
    skinColor: '#a67450',
    hairColor: '#8d877f',
    accentColor: '#c9933b',
    outfitStyle: 'kurta',
    appearance: {
      gender: 'male',
      ageGroup: 'senior',
      heightScale: 0.95,
      widthScale: 0.96,
      hairStyle: 'receding_senior',
      facialHair: 'beard',
      hasGlasses: true,
      footwear: 'sandals',
    },
  },
];

export interface HumanArtTourState {
  active: boolean;
  castIndex: number; // 0..4
  showAllLineup: boolean;
  vehicle: VehicleCategory;
  view: HumanTourView;
}

let state: HumanArtTourState = {
  active: false,
  castIndex: 0,
  showAllLineup: false,
  vehicle:'motorcycle',
  view: 'front',
};

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((cb) => cb());
}

export function getHumanArtTourSnapshot(): HumanArtTourState {
  return state;
}

export function isHumanArtTourActive(): boolean {
  return state.active;
}

export function updateHumanArtTour(patch: Partial<HumanArtTourState>): void {
  state = { ...state, ...patch };
  emit();
}

export function toggleHumanArtTour(active?: boolean): void {
  state = { ...state, active: active !== undefined ? active : !state.active };
  emit();
}

export function subscribeHumanArtTour(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useHumanArtTour(): HumanArtTourState {
  return useSyncExternalStore(
    subscribeHumanArtTour,
    getHumanArtTourSnapshot,
    getHumanArtTourSnapshot,
  );
}

export function resolveTourPoseMode(view: HumanTourView, elapsedSec: number): CharacterAnimMode {
  switch (view) {
    case 'run': case 'talk': case 'mount': case 'dismount': case 'stand_up': return view;
    case 'walk':
      return 'walk';
    case 'sit':
      return 'sit';
    case 'action': {
      const phase = elapsedSec % 3.6;
      if (phase < 1.1) return 'jump_airborne';
      if (phase < 2.3) return 'knockdown';
      return 'recover';
    }
    case 'vehicle_ik':
      return 'ride_bike';
    case 'face':
    case 'front':
    case 'side_back':
    default:
      return 'idle';
  }
}
