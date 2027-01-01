import {NPC_BY_ID} from '../../data/npcPopulation';
import { DIALOGUE_TREES, MISSIONS, PRIMARY_MISSION_ID } from '../../data/missions';
import { getActivityById } from '../../data/activities';
import { getVisibleDialogueChoices } from '../../data/dialogueDb';
import { VEHICLE_SPECS } from '../../data/vehicles';
import { soundEngine } from '../../systems/audio';
import { crimeSystem } from '../../systems/crimeSystem';
import { inputManager } from '../../systems/input';
import { liveWorld } from '../../systems/liveWorld';
import {
  DEFAULT_UNLOCKED_ACTIVITIES,
  evaluateMissionStatus,
  resolveCampaignEnding,
} from '../../systems/missionEngine';
import { playVoiceLine, stopVoiceLine } from '../../systems/voiceHook';
import type { GangFaction, MissionStep } from '../../types/game';
import type { MissionSlice, SliceCreator } from './types';

function applyReputationDelta(delta?: Partial<Record<GangFaction, number>>): void {
  if (!delta) return;
  for (const [faction, amount] of Object.entries(delta)) {
    if (typeof amount === 'number' && Number.isFinite(amount) && amount !== 0) {
      crimeSystem.adjustGangReputation(faction as GangFaction, amount);
    }
  }
}

function getCurrentStep(activeMissionId: string, missionStepId: string): MissionStep | undefined {
  const mission = MISSIONS[activeMissionId];
  return mission?.steps.find((s) => s.id === missionStepId);
}

export const createMissionSlice: SliceCreator<MissionSlice> = (set, get) => ({
  activeMissionId: PRIMARY_MISSION_ID,
  missionStepId: MISSIONS[PRIMARY_MISSION_ID].steps[0].id,
  completedMissions: [],
  failedMissions: [],
  choices: {},
  storyFlags: {},
  unlockedActivities: [...DEFAULT_UNLOCKED_ACTIVITIES],
  stepProgress: 0,
  stepTimerSec: 0,
  endingId: null,
  failedReason: null,
  rewardsEarned: 0,
  journalOpen: false,
  interactionTarget: null,
  activeDialogueId: null,
  activeDialogueNodeId: null,
  activeDialogueNpcId: null,
  conversationCounts: {},

  setInteractionTarget: (target) => {
    const prev = get().interactionTarget;
    if (
      prev?.id === target?.id &&
      prev?.type === target?.type &&
      prev?.label === target?.label
    ) {
      return;
    }
    set({ interactionTarget: target });
  },

  setJournalOpen: (open) => {
    if (open) {
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock();
      }
      inputManager.clearAll();
      set({ journalOpen: true, mapOpen: false, settingsOpen: false });
    } else {
      set({ journalOpen: false });
    }
  },

  toggleJournal: () => {
    const st = get();
    if (st.phase !== 'playing' && !st.journalOpen) return;
    get().setJournalOpen(!st.journalOpen);
  },

  openDialogue: (npcId, dialogueId) => {
    const st = get();
    let resolvedId = dialogueId;

    // Campaign step dialogue override takes priority for active story targets
    const currentStep = getCurrentStep(st.activeMissionId, st.missionStepId);
    if (
      currentStep &&
      currentStep.targetNpcId === npcId &&
      currentStep.dialogueOverrideId &&
      DIALOGUE_TREES[currentStep.dialogueOverrideId]
    ) {
      resolvedId = currentStep.dialogueOverrideId;
    } else if (st.activeMissionId === PRIMARY_MISSION_ID) {
      // Context-sensitive dialogue guards prevent Mission 1 regression and duplicate cash exploits
      if (npcId === 'npc_chaiwala' && st.missionStepId !== 'talk_chaiwala') {
        resolvedId = 'dlg_chaiwala_idle';
      } else if (npcId === 'npc_haveli_guard') {
        if (st.missionStepId === 'talk_chaiwala' || st.missionStepId === 'mount_bike') {
          resolvedId = 'dlg_haveli_guard_idle';
        } else if (st.missionStepId === 'return_bablu' || st.missionStepId === 'complete') {
          resolvedId = 'dlg_haveli_guard_after';
        }
      } else if (npcId === 'npc_bablu') {
        if (st.missionStepId === 'return_bablu') {
          resolvedId = 'dlg_bablu';
        } else if (st.missionStepId === 'complete') {
          resolvedId = 'dlg_bablu_after';
        } else {
          resolvedId = 'dlg_bablu_idle';
        }
      }
    } else if (
      currentStep &&
      currentStep.targetNpcId === npcId &&
      (currentStep.objectiveType === 'talk' || currentStep.objectiveType === 'deliver') &&
      !DIALOGUE_TREES[resolvedId]
    ) {
      // If a mission step targets an NPC without a dedicated tree, advance seamlessly
      get().advanceMissionStep(currentStep.nextStepId ?? 'complete');
      return;
    }

    const tree = DIALOGUE_TREES[resolvedId];
    if (!tree) {
      if (currentStep && currentStep.targetNpcId === npcId) {
        get().advanceMissionStep(currentStep.nextStepId ?? 'complete');
      }
      return;
    }
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
    const prevCount = st.conversationCounts[resolvedId] ?? 0;
    // An interrupted deal has already changed cash and reputation. Resume its response.
    const deal = resolvedId === "dlg_chaiwala" && st.choices.tea_stall_deal
      ? tree.nodes.root.choices?.find(c => c.effect?.choiceKey === "tea_stall_deal" && c.effect.choiceValue === st.choices.tea_stall_deal)
      : undefined;
    const startNodeId = deal?.nextNodeId ?? (
      prevCount > 0 && tree.repeatStartNodeId && tree.nodes[tree.repeatStartNodeId]
        ? tree.repeatStartNodeId
        : tree.startNodeId);
    const startNode = tree.nodes[startNodeId];

    inputManager.clearAll();
    soundEngine.playDialogueChime();
    soundEngine.updateEngine(false, 0, false);
    if (startNode && !get().settings.muted) {
      playVoiceLine({
        voiceLineId: startNode.voiceLineId??dialogueId,
        volume:get().settings.volume,
        gender:NPC_BY_ID[npcId]?.appearance?.gender,
        speaker: startNode.speaker,
        text: startNode.text,
      });
    }
    liveWorld.talkingNpcId = npcId;
    set({
      phase: 'dialogue',
      activeDialogueId: resolvedId,
      activeDialogueNodeId: startNodeId,
      activeDialogueNpcId: npcId,
      journalOpen: false,
      mapOpen: false,
      conversationCounts: {
        ...st.conversationCounts,
        [resolvedId]: prevCount + 1,
      },
    });
  },

  selectDialogueChoice: (choiceId) => {
    const st = get();
    if (!st.activeDialogueId || !st.activeDialogueNodeId) return;
    const tree = DIALOGUE_TREES[st.activeDialogueId];
    const node = tree?.nodes[st.activeDialogueNodeId];
    const visibleChoices = getVisibleDialogueChoices(
      node?.choices,
      {
        relationships: st.relationships,
        missionStepId: st.missionStepId,
        completedMissions: st.completedMissions,
        choices: st.choices,
        money: st.money,
        wantedLevel: st.wantedLevel,
        timeOfDay: st.settings.timeOfDay,
        repeatCount: st.conversationCounts[st.activeDialogueId] ?? 1,
      },
      tree?.relationshipKey,
    );
    const choice = visibleChoices.find((c) => c.id === choiceId);
    if (!choice) return;

    // Guard Constable bribe: require wanted stars > 0 and enough money
    if (st.activeDialogueId === 'dlg_constable' && choice.id === 'clear_wanted') {
      if (st.wantedLevel <= 0) {
        get().pushToast('You do not have any wanted stars to clear.', 'info');
        return;
      }
      if (st.money < 500) {
        get().pushToast('Not enough cash (requires ₹500).', 'danger');
        return;
      }
    }

    // Guard Pappu's ₹200 chai tip if player cannot afford it
    if (st.activeDialogueId === 'dlg_chaiwala' && choice.id === 'pay_tip' && st.money < 200) {
      get().pushToast('Not enough cash (requires ₹200).', 'danger');
      return;
    }

    soundEngine.playUiConfirm();
    if (choice.effect) {
      const repeatMunnaChallenge =
        st.activeDialogueId === 'dlg_munna' &&
        choice.id === 'challenge' &&
        st.choices.munna_first_impression === 'defiant';
      st.applyEffect(
        repeatMunnaChallenge
          ? { ...choice.effect, wantedDelta: 0, toast: 'Munna keeps his eyes on you.' }
          : choice.effect,
      );
    }

    if (choice.nextNodeId && tree.nodes[choice.nextNodeId]) {
      const nextNode = tree.nodes[choice.nextNodeId];
      if (!get().settings.muted) {
        playVoiceLine({
          voiceLineId: nextNode.voiceLineId??nextNode.id,
          volume:get().settings.volume,
          gender:NPC_BY_ID[get().activeDialogueNpcId??'']?.appearance?.gender,
          speaker: nextNode.speaker,
          text: nextNode.text,
        });
      }
      set({ activeDialogueNodeId: choice.nextNodeId });
    } else {
      const after = get();
      if (after.phase === 'dialogue') {
        stopVoiceLine();
        liveWorld.talkingNpcId = null;
        inputManager.clearAll();
        set({
          phase: 'playing',
          activeDialogueId: null,
          activeDialogueNodeId: null,
          activeDialogueNpcId: null,
        });
      }
    }
  },

  closeDialogue: () => {
    const st = get();
    const talkNpcId = st.activeDialogueNpcId;
    stopVoiceLine();
    liveWorld.talkingNpcId = null;
    inputManager.clearAll();

    // If a non-override mission step simply required speaking with this NPC, allow seamless progression on exit
    const currentStep = getCurrentStep(st.activeMissionId, st.missionStepId);
    const shouldAutoAdvance =
      st.phase === 'dialogue' &&
      talkNpcId &&
      currentStep &&
      currentStep.targetNpcId === talkNpcId &&
      !currentStep.dialogueOverrideId &&
      st.activeMissionId !== PRIMARY_MISSION_ID &&
      (currentStep.objectiveType === 'talk' || currentStep.objectiveType === 'deliver');

    const preservedPhase =
      st.phase === 'missionComplete' || st.phase === 'missionFailed' ? st.phase : 'playing';

    set({
      phase: preservedPhase,
      activeDialogueId: null,
      activeDialogueNodeId: null,
      activeDialogueNpcId: null,
    });

    if (shouldAutoAdvance && currentStep) {
      get().advanceMissionStep(currentStep.nextStepId ?? 'complete');
    }
  },

  applyEffect: (effect) => {
    const st = get();
    const nextMoney = Math.max(0, st.money + (effect.moneyDelta ?? 0));
    const nextWanted = Math.max(0, Math.min(5, st.wantedLevel + (effect.wantedDelta ?? 0)));
    const nextHealth = Math.max(10, Math.min(st.maxHealth, st.health + (effect.healthDelta ?? 0)));
    const nextChoices = effect.choiceKey
      ? { ...st.choices, [effect.choiceKey]: effect.choiceValue ?? 'yes' }
      : st.choices;
    const nextFlags = effect.storyFlag
      ? { ...st.storyFlags, [effect.storyFlag]: true }
      : st.storyFlags;
    const nextUnlocked =
      effect.unlockCharacter && !st.unlockedCharacters.includes(effect.unlockCharacter)
        ? [...st.unlockedCharacters, effect.unlockCharacter]
        : st.unlockedCharacters;
    const nextActivities =
      effect.unlockActivity && !st.unlockedActivities.includes(effect.unlockActivity)
        ? [...st.unlockedActivities, effect.unlockActivity]
        : st.unlockedActivities;

    set({
      money: nextMoney,
      wantedLevel: nextWanted,
      health: nextHealth,
      choices: nextChoices,
      storyFlags: nextFlags,
      unlockedCharacters: nextUnlocked,
      unlockedActivities: nextActivities,
    });

    if (effect.wantedDelta && effect.wantedDelta !== 0) {
      crimeSystem.forceWantedLevel(nextWanted, liveWorld.playerPos.x, liveWorld.playerPos.z);
    }

    if (effect.relationshipDelta) {
      get().adjustRelationship(effect.relationshipDelta.npcId, effect.relationshipDelta.delta);
    }

    if (effect.reputationDelta) {
      applyReputationDelta(effect.reputationDelta);
    }

    if (effect.districtHostilityDelta) {
      crimeSystem.adjustDistrictHostility(
        effect.districtHostilityDelta.districtId,
        effect.districtHostilityDelta.delta,
      );
    }

    if (effect.toast) {
      get().pushToast(effect.toast, effect.wantedDelta && effect.wantedDelta > 0 ? 'danger' : 'gold');
    }

    if (effect.failMissionReason) {
      get().failMission(effect.failMissionReason);
      return;
    }

    if (effect.advanceMissionTo) {
      get().advanceMissionStep(effect.advanceMissionTo);
    }
  },

  advanceMissionStep: (stepId) => {
    const st = get();
    const mission = MISSIONS[st.activeMissionId];
    if (!mission) return;
    const prevStep = mission.steps.find((s) => s.id === st.missionStepId);
    const nextFlags = prevStep?.setFlag
      ? { ...st.storyFlags, [prevStep.setFlag]: true }
      : st.storyFlags;

    const step = mission.steps.find((s) => s.id === stepId);
    liveWorld.activeMarkerPos = step?.markerPos ? { ...step.markerPos } : null;

    if (stepId === 'complete' && !st.completedMissions.includes(st.activeMissionId)) {
      soundEngine.playMissionComplete();
      const reward = mission.rewardMoney;
      applyReputationDelta(mission.rewardReputation);

      if (mission.rewardTrust) {
        for (const [npcId, delta] of Object.entries(mission.rewardTrust)) {
          get().adjustRelationship(npcId, delta);
        }
      }

      if (mission.rewardDistrictHostility) {
        for (const [dId, delta] of Object.entries(mission.rewardDistrictHostility)) {
          if (typeof delta === 'number') {
            crimeSystem.adjustDistrictHostility(
              dId as keyof typeof mission.rewardDistrictHostility,
              delta,
            );
          }
        }
      }

      const finalFlags = mission.storyFlagOnComplete
        ? { ...nextFlags, [mission.storyFlagOnComplete]: true }
        : nextFlags;
      const nextActivities =
        mission.unlocksActivity && !st.unlockedActivities.includes(mission.unlocksActivity)
          ? [...st.unlockedActivities, mission.unlocksActivity]
          : st.unlockedActivities;

      const resolvedEnding = mission.isEndingMission
        ? resolveCampaignEnding(
            st.choices,
            get().relationships,
            crimeSystem.toSaveState().gangReputation,
          ).id
        : st.endingId;

      liveWorld.talkingNpcId = null;
      inputManager.clearAll();
      set({
        missionStepId: 'complete',
        completedMissions: [...st.completedMissions, st.activeMissionId],
        failedMissions: st.failedMissions.filter((id) => id !== st.activeMissionId),
        storyFlags: finalFlags,
        unlockedActivities: nextActivities,
        stepProgress: 0,
        stepTimerSec: 0,
        endingId: resolvedEnding,
        failedReason: null,
        rewardsEarned: st.rewardsEarned + reward,
        money: st.money + reward,
        phase: 'missionComplete',
        activeDialogueId: null,
        activeDialogueNodeId: null,
        activeDialogueNpcId: null,
      });
      get().saveGame(true);
      return;
    }

    set({
      missionStepId: stepId,
      storyFlags: nextFlags,
      stepProgress: 0,
      stepTimerSec: step?.timeLimitSec ?? 0,
      failedReason: null,
    });
    if (step) {
      get().pushToast(`Objective updated: ${step.title}`, 'gold');
    }
    get().saveGame(true);
  },

  advanceStepProgress: (delta) => {
    const st = get();
    if (st.phase !== 'playing') return;
    const step = getCurrentStep(st.activeMissionId, st.missionStepId);
    if (!step) return;
    const nextProgress = Math.max(0, st.stepProgress + delta);
    const type = step.objectiveType;
    const needed =
      type === 'survive' || type === 'protect'
        ? step.durationSec ?? 0
        : step.targetCount ?? 1;

    set({ stepProgress: nextProgress });
    if (needed > 0 && nextProgress >= needed) {
      get().advanceMissionStep(step.nextStepId ?? 'complete');
    }
  },

  tickMissionTimer: (dt) => {
    const st = get();
    if (st.phase !== 'playing' || st.journalOpen || st.mapOpen) return;
    const step = getCurrentStep(st.activeMissionId, st.missionStepId);
    if (!step || typeof step.timeLimitSec !== 'number' || step.timeLimitSec <= 0) return;
    const current = st.stepTimerSec > 0 ? st.stepTimerSec : step.timeLimitSec;
    const next = Math.max(0, current - dt);
    if (next <= 0) {
      get().failMission('Objective timer expired before completion.');
    } else if (Math.abs(next - st.stepTimerSec) >= 0.25 || st.stepTimerSec === 0) {
      set({ stepTimerSec: next });
    }
  },

  failMission: (reason) => {
    const st = get();
    if (st.activeMissionId === 'freeroam') return;
    stopVoiceLine();
    liveWorld.talkingNpcId = null;
    inputManager.clearAll();
    const alreadyFailed = st.failedMissions.includes(st.activeMissionId);
    set({
      phase: 'missionFailed',
      failedReason: reason,
      failedMissions: alreadyFailed ? st.failedMissions : [...st.failedMissions, st.activeMissionId],
      stepTimerSec: 0,
      stepProgress: 0,
      activeDialogueId: null,
      activeDialogueNodeId: null,
      activeDialogueNpcId: null,
    });
    get().pushToast(`Mission failed: ${reason}`, 'danger');
    get().saveGame(true);
  },

  abandonMission: () => {
    liveWorld.activeMarkerPos = null;
    set({
      activeMissionId: 'freeroam',
      missionStepId: 'complete',
      stepProgress: 0,
      stepTimerSec: 0,
      failedReason: null,
      phase: 'playing',
      journalOpen: false,
    });
    get().pushToast('Returned to open-world free roam.', 'info');
    get().saveGame(true);
  },

  setStoryFlag: (flag, value = true) => {
    set((st) => ({
      storyFlags: { ...st.storyFlags, [flag]: value },
    }));
  },

  completeActivity: (activityId) => {
    const activity = getActivityById(activityId);
    if (!activity) return false;
    const st = get();
    if (!st.unlockedActivities.includes(activityId)) {
      get().pushToast(`${activity.name} is still locked. Progress the story to unlock it.`, 'info');
      return false;
    }
    if (activity.cost > 0 && st.money < activity.cost) {
      get().pushToast(`Requires ₹${activity.cost.toLocaleString('en-IN')}.`, 'danger');
      return false;
    }

    let nextHealth = st.health;
    let nextWanted = st.wantedLevel;
    let message = `${activity.name} complete.`;

    if(activity.kind==='study'){
      get().advanceGameClock(1);
      nextHealth=Math.min(st.maxHealth,st.health+25);
      message=activity.shortLabel+' finished. One hour passed.';
    } else if (activity.kind === 'film') {
      get().advanceGameClock(2);
      nextHealth = Math.min(st.maxHealth, nextHealth + 30);
      message = 'The credits roll. Two hours have passed.';
    } else if (activity.kind === 'heal') {
      nextHealth = st.maxHealth;
      message = `${activity.name}: Full health restored.`;
    } else if (activity.kind === 'repair') {
      const targetId = st.activeVehicleId ?? 'hero_motorcycle';
      const veh = liveWorld.vehicles[targetId];
      if (veh) {
        veh.health = VEHICLE_SPECS[veh.category].maxHealth;
        veh.fuel = 100;
        if (st.activeVehicleId === targetId) {
          liveWorld.activeVehicleHealth = veh.health;
          liveWorld.activeEngineOn = true;
        }
      }
      message = `${activity.name}: Vehicle repaired and tuned.`;
    } else if (activity.kind === 'rest') {
      nextHealth = st.maxHealth;
      nextWanted = Math.max(0, st.wantedLevel - 1);
      crimeSystem.forceWantedLevel(nextWanted, liveWorld.playerPos.x, liveWorld.playerPos.z);
      crimeSystem.suspicion = 0;
      crimeSystem.syncLive(liveWorld.playerPos.x, liveWorld.playerPos.z);
      get().advanceGameClock(6);
      message = `${activity.name}: Rested 6 hours, heat reduced.`;
    } else if (activity.kind === 'law') {
      crimeSystem.suspicion = Math.max(0, crimeSystem.suspicion - 40);
      crimeSystem.syncLive(liveWorld.playerPos.x, liveWorld.playerPos.z);
      message = `${activity.name}: Intel logged (+₹${activity.rewardMoney}).`;
    } else if (activity.rewardMoney > 0) {
      message = `${activity.name}: Earned ₹${activity.rewardMoney.toLocaleString('en-IN')}.`;
    }

    applyReputationDelta(activity.reputationDelta);
    const nextMoney = Math.max(0, st.money - activity.cost + activity.rewardMoney);
    const nextEarned = st.rewardsEarned + activity.rewardMoney;

    soundEngine.playUiConfirm();
    set({
      money: nextMoney,
      health: nextHealth,
      wantedLevel: nextWanted,
      rewardsEarned: nextEarned,
    });
    get().pushToast(message, activity.rewardMoney > 0 ? 'gold' : 'success');
    get().saveGame(true);
    return true;
  },

  startMission: (missionId, openBriefing = true) => {
    const mission = MISSIONS[missionId];
    if (!mission) return false;
    const st = get();
    const evalRes = evaluateMissionStatus(mission, {
      activeMissionId: st.activeMissionId,
      completedMissions: st.completedMissions,
      failedMissions: st.failedMissions,
      choices: st.choices,
      gangReputation: crimeSystem.toSaveState().gangReputation,
    });
    if (evalRes.status === 'locked') {
      get().pushToast(evalRes.lockReasons[0] ?? 'Complete prerequisites first.', 'info');
      return false;
    }
    const firstStep = mission.steps[0];
    liveWorld.activeMarkerPos = firstStep?.markerPos ? { ...firstStep.markerPos } : null;
    set({
      checkpoint: st.inVehicle || st.activeInteriorId ? undefined :
        {pos:{...liveWorld.playerPos},yaw:liveWorld.playerYaw},
      activeMissionId: missionId,
      missionStepId: firstStep?.id ?? 'complete',
      stepProgress: 0,
      stepTimerSec: firstStep?.timeLimitSec ?? 0,
      failedReason: null,
      journalOpen: false,
      mapOpen: false,
      phase: openBriefing ? 'briefing' : 'playing',
      activeDialogueId: null,
      activeDialogueNodeId: null,
      activeDialogueNpcId: null,
    });
    get().saveGame(true);
    return true;
  },
});
