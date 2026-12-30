import { venues } from '../world/venues';
import type {
  ActivityId,
  CampaignEndingId,
  GangFaction,
  MissionDefinition,
  MissionId,
  MissionStep,
} from '../types/game';

export type MissionStatus = 'completed' | 'active' | 'available' | 'locked' | 'failed';

export interface MissionGateState {
  activeMissionId: MissionId;
  completedMissions: MissionId[];
  failedMissions: MissionId[];
  choices: Record<string, string>;
  gangReputation: Partial<Record<GangFaction, number>>;
}

export interface MissionStatusResult {
  status: MissionStatus;
  lockReasons: string[];
}

export interface CampaignEndingSummary {
  id: CampaignEndingId;
  title: string;
  subtitle: string;
  epilogue: string;
  accentColor: string;
}

export const CAMPAIGN_ENDINGS: Record<CampaignEndingId, CampaignEndingSummary> = {
  tripathi_successor: {
    id: 'tripathi_successor',
    title: 'Crown of Mirzapur',
    subtitle: 'Tripathi Successor Ending',
    epilogue:
      'You kept your word to the haveli and outlasted every rival on the Purvanchal belt. The courtyard gates open without a challenge—though every alliance carries a price in silence.',
    accentColor: '#d9a441',
  },
  independent_kingpin: {
    id: 'independent_kingpin',
    title: 'New Roads, New Name',
    subtitle: 'Independent Rise Ending',
    epilogue:
      'Neither the old haveli nor Kotwali Thana holds your ledger now. From the bazaar chowk to the riverfront godowns, Mirzapur answers to the pact you built with your own hands.',
    accentColor: '#c8372d',
  },
  purvanchal_reckoning: {
    id: 'purvanchal_reckoning',
    title: 'The Dawn Over the Ghats',
    subtitle: 'Reckoning & Law Ending',
    epilogue:
      'The sealed ledgers reached the district magistrate before sunrise. As police sirens echo across the chowk, the town breathes—uncertain what replaces the thrones that fell.',
    accentColor: '#5ec2b7',
  },
};

/**
 * Evaluates whether a mission is completed, active, available, failed, or locked
 * based on prerequisites, branching choice gates, and gang reputation.
 */
export function evaluateMissionStatus(
  mission: MissionDefinition,
  state: MissionGateState,
): MissionStatusResult {
  if (state.completedMissions.includes(mission.id)) {
    return { status: 'completed', lockReasons: [] };
  }
  if (state.activeMissionId === mission.id) {
    return { status: 'active', lockReasons: [] };
  }

  const lockReasons: string[] = [];
  const completedSet = new Set(state.completedMissions);

  for (const prereq of mission.prerequisites) {
    if (!completedSet.has(prereq)) {
      lockReasons.push(`Requires prerequisite mission (${prereq.replace(/_/g, ' ')})`);
    }
  }

  if (mission.requiredChoice) {
    const actual = state.choices[mission.requiredChoice.key];
    if (actual !== mission.requiredChoice.value) {
      lockReasons.push(
        `Requires decision: ${mission.requiredChoice.key.replace(/_/g, ' ')} = ${mission.requiredChoice.value}`,
      );
    }
  }

  if (mission.minReputation) {
    const current = state.gangReputation[mission.minReputation.faction] ?? 0;
    if (current < mission.minReputation.value) {
      lockReasons.push(
        `Requires ${mission.minReputation.faction} reputation ≥ ${mission.minReputation.value}`,
      );
    }
  }

  if (lockReasons.length > 0) {
    return { status: 'locked', lockReasons };
  }

  if (state.failedMissions.includes(mission.id)) {
    return { status: 'failed', lockReasons: [] };
  }

  return { status: 'available', lockReasons: [] };
}

export interface StepEvalContext {
  playerX: number;
  playerZ: number;
  inVehicle: boolean;
  wantedLevel: number;
  stepProgress: number;
  stepTimerSec: number;
  choices: Record<string, string>;
}

export interface StepEvalResult {
  completed: boolean;
  failed: boolean;
  failReason?: string;
}

/**
 * Pure condition check for passive/continuous objective progression (reach, drive,
 * escape_police, timed failure, wanted cap failure, choice satisfaction).
 * Interactive steps (talk, collect, investigate, defeat) trigger explicitly via action callbacks.
 */
export function evaluatePassiveStep(step: MissionStep, ctx: StepEvalContext): StepEvalResult {
  if (typeof step.failIfWantedAbove === 'number' && ctx.wantedLevel > step.failIfWantedAbove) {
    return {
      completed: false,
      failed: true,
      failReason: `Police wanted level exceeded ${step.failIfWantedAbove}★.`,
    };
  }

  if (typeof step.timeLimitSec === 'number' && step.timeLimitSec > 0 && ctx.stepTimerSec <= 0) {
    return {
      completed: false,
      failed: true,
      failReason: 'Objective timer expired before completion.',
    };
  }

  const type = step.objectiveType ?? (step.targetNpcId ? 'talk' : step.requiresVehicle ? 'drive' : 'reach');

  if (type === 'choice' && step.choiceKey && ctx.choices[step.choiceKey]) {
    return { completed: true, failed: false };
  }

  if (type === 'escape_police') {
    if (ctx.wantedLevel === 0) return { completed: true, failed: false };
    return { completed: false, failed: false };
  }

  if ((type === 'survive' || type === 'protect') && typeof step.durationSec === 'number' && step.durationSec > 0) {
    if (ctx.stepProgress >= step.durationSec) return { completed: true, failed: false };
    return { completed: false, failed: false };
  }

  if (type === 'defeat' || type === 'collect' || type === 'investigate') {
    const need = step.targetCount ?? 1;
    if (ctx.stepProgress >= need) return { completed: true, failed: false };
    return { completed: false, failed: false };
  }

  if (step.markerPos && (type === 'reach' || type === 'drive' || type === 'deliver' || type === 'timed' || type === 'follow')) {
    if (step.requiresVehicle && !ctx.inVehicle) {
      return { completed: false, failed: false };
    }
    const radius = step.triggerRadius ?? 6.5;
    const dist = Math.hypot(ctx.playerX - step.markerPos.x, ctx.playerZ - step.markerPos.z);
    if (dist <= radius) {
      return { completed: true, failed: false };
    }
  }

  return { completed: false, failed: false };
}

/**
 * Resolves the campaign ending from accumulated player decisions, character trust, and gang reputation.
 */
export function resolveCampaignEnding(
  choices: Record<string, string>,
  relationships: Record<string, number>,
  gangReputation: Partial<Record<GangFaction, number>>,
): CampaignEndingSummary {
  let tripathiScore = (gangReputation.tripathi ?? 0) * 0.6 + (relationships.npc_kaleen ?? 0) * 0.8 + (relationships.npc_munna ?? 0) * 0.4;
  let independentScore = (relationships.npc_bablu ?? 0) * 0.8 + (relationships.npc_golu ?? 0) * 0.4 + (relationships.npc_sweety ?? 0) * 0.4 - (gangReputation.tripathi ?? 0) * 0.25;
  let lawScore = (gangReputation.police ?? 0) * 0.9 + (relationships.npc_maurya ?? 0) * 1.1 + (gangReputation.civilian ?? 0) * 0.5;

  if (choices.campaign_allegiance === 'tripathi_crown') tripathiScore += 60;
  if (choices.campaign_allegiance === 'independent_rise') independentScore += 60;
  if (choices.campaign_allegiance === 'law_order') lawScore += 60;

  if (choices.kaleen_pact === 'loyal') tripathiScore += 25;
  if (choices.kaleen_pact === 'defiant') independentScore += 25;
  if (choices.maurya_deal === 'cooperate') lawScore += 35;
  if (choices.maurya_deal === 'refuse') lawScore -= 15;
  if (choices.final_ledger === 'hand_to_maurya') lawScore += 45;
  if (choices.final_ledger === 'burn_ledger') independentScore += 40;
  if (choices.final_ledger === 'deliver_kaleen') tripathiScore += 45;

  if (lawScore >= tripathiScore && lawScore >= independentScore) {
    return CAMPAIGN_ENDINGS.purvanchal_reckoning;
  }
  if (tripathiScore >= independentScore) {
    return CAMPAIGN_ENDINGS.tripathi_successor;
  }
  return CAMPAIGN_ENDINGS.independent_kingpin;
}

export const DEFAULT_UNLOCKED_ACTIVITIES: ActivityId[] = [
  'dhaba_meal',
  'garage_tune',
  'safehouse_rest',
  'tea_gossip',
  ...venues.map(v=>v.activity.id),
];
