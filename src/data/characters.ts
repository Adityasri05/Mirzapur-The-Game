import type { CharacterId, CharacterProfile } from '../types/game';
import { OPEN_WORLD_NPCS } from './npcPopulation';

/**
 * Modular placeholder character registry for Mirzapur – Open World.
 * Original low-poly composite designs only — no actor likenesses or ripped assets.
 */
export const CHARACTER_PROFILES: Record<CharacterId, CharacterProfile> = {
  guddu: {
    id: 'guddu',
    name: 'Guddu Pandit',
    title: 'Protagonist',
    shirtColor: '#e8e0cf',
    pantsColor: '#364152',
    skinColor: '#b77f59',
    hairColor: '#1b1614',
    accentColor: '#c8372d',
    description: 'Ambitious younger brother navigating the dust and ambition of Mirzapur.',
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
    unlockedByDefault: true,
  },
  bablu: {
    id: 'bablu',
    name: 'Bablu Pandit',
    title: 'Strategist',
    shirtColor: '#5c7c8a',
    pantsColor: '#2d3138',
    skinColor: '#bd855e',
    hairColor: '#1d1815',
    accentColor: '#d9a441',
    description: 'Level-headed thinker who sees the ledger behind every deal in town.',
    outfitStyle: 'shirt',
    appearance: {
      gender: 'male',
      ageGroup: 'young',
      heightScale: 1.0,
      widthScale: 0.97,
      hairStyle: 'parted_neat',
      hasGlasses: true,
      footwear: 'shoes',
    },
    unlockedByDefault: true,
  },
  munna: {
    id: 'munna',
    name: 'Munna Tripathi',
    title: 'Heir',
    shirtColor: '#8f2924',
    pantsColor: '#1f1d1d',
    skinColor: '#b37b55',
    hairColor: '#151210',
    accentColor: '#d9a441',
    description: 'Restless heir of the Tripathi compound, eager to command the town.',
    outfitStyle: 'kurta',
    appearance: {
      gender: 'male',
      ageGroup: 'young',
      heightScale: 0.99,
      widthScale: 0.99,
      hairStyle: 'swept_back',
      facialHair: 'mustache',
      footwear: 'sandals',
    },
    unlockedByDefault: false,
  },
  kaleen: {
    id: 'kaleen',
    name: 'Kaleen Bhaiya',
    title: 'Patriarch',
    shirtColor: '#262320',
    pantsColor: '#dfd6c4',
    skinColor: '#a87451',
    hairColor: '#3a3430',
    accentColor: '#d9a441',
    description: 'Quiet power behind the sandstone gates of the Tripathi estate.',
    outfitStyle: 'jacket',
    appearance: {
      gender: 'male',
      ageGroup: 'senior',
      heightScale: 1.03,
      widthScale: 1.04,
      hairStyle: 'receding_senior',
      facialHair: 'mustache',
      footwear: 'shoes',
    },
    unlockedByDefault: false,
  },
};

export const NPC_ROSTER = OPEN_WORLD_NPCS;
export { OPEN_WORLD_NPCS, NPC_BY_ID, POLICE_PATROL_NPCS, getNpcsByDistrict } from './npcPopulation';
