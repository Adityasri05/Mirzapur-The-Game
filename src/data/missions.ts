import type { DialogueTree, GangFaction, MissionDefinition, MissionId } from '../types/game';
import { CAMPAIGN_MAIN_LIST, MAIN_MISSION_IDS } from './campaignMain';
import { SIDE_MISSIONS_LIST } from './campaignSide';
import { CAMPAIGN_DIALOGUES } from './campaignDialogues';
import { DIALOGUE_DB } from './dialogueDb';
import { evaluateMissionStatus } from '../systems/missionEngine';

/**
 * Modular story & mission framework designed to accommodate future licensed
 * adaptations without rewriting core gameplay systems.
 */
export const PRIMARY_MISSION_ID: MissionId = 'ledger_at_the_crossroads';
export const LEGACY_MISSION_ID_MAP: Record<string, MissionId> = {
  ep1_crossroads: 'ledger_at_the_crossroads',
};

const FREEROAM_MISSION: MissionDefinition = {
  id: 'freeroam',
  category: 'activity',
  title: 'Streets of Mirzapur',
  summary:
    'The interconnected town, highway, farmland, estate, and industrial yards are open to explore.',
  prerequisites: [],
  involvedCharacters: ['guddu', 'bablu'],
  rewardMoney: 0,
  rewardNote: '',
  disclaimer: '',
  steps: [
    {
      id: 'complete',
      title: 'Explore the World',
      objective: 'Ride along the main road, highway corridor, estate, Thana, or rural outskirts.',
    },
  ],
};

export const MISSION_LIST: MissionDefinition[] = [
  ...CAMPAIGN_MAIN_LIST,
  ...SIDE_MISSIONS_LIST,
];

/**
 * Episode-free, interconnected open-world mission registry.
 * Aggregates 26 Main Campaign missions, 16 Side Missions, and free-roam mode.
 */
export const MISSIONS: Record<MissionId, MissionDefinition> = Object.fromEntries([
  ...CAMPAIGN_MAIN_LIST.map((m) => [m.id, m] as const),
  ...SIDE_MISSIONS_LIST.map((m) => [m.id, m] as const),
  [FREEROAM_MISSION.id, FREEROAM_MISSION] as const,
]);

export { CAMPAIGN_MAIN_LIST, MAIN_MISSION_IDS, SIDE_MISSIONS_LIST };

export function resolveMissionId(id: string | undefined | null): MissionId {
  if (!id) return PRIMARY_MISSION_ID;
  const mapped = LEGACY_MISSION_ID_MAP[id] ?? id;
  return MISSIONS[mapped] ? mapped : PRIMARY_MISSION_ID;
}

export function getAvailableMissions(
  completedIds: MissionId[],
  choices: Record<string, string> = {},
  gangReputation: Partial<Record<GangFaction, number>> = {},
): MissionDefinition[] {
  return MISSION_LIST.filter((m) => {
    const res = evaluateMissionStatus(m, {
      activeMissionId: '',
      completedMissions: completedIds,
      failedMissions: [],
      choices,
      gangReputation,
    });
    return res.status === 'available';
  });
}

export const DIALOGUE_TREES: Record<string, DialogueTree> = {
  ...DIALOGUE_DB,
  ...CAMPAIGN_DIALOGUES,
};
