import {neighbours} from './neighbours';
import type {
  DialogueChoice,
  DialogueCondition,
  DialogueTree,
  MissionId,
  MissionStepId,
  TimeOfDay,
} from '../types/game';

/**
 * Context passed to the condition evaluator so dialogue branches can react
 * dynamically to relationships, mission progress, repeat count, cash, wanted level, and time.
 */
export interface DialogueEvalContext {
  relationships: Record<string, number>;
  missionStepId: MissionStepId;
  completedMissions: MissionId[];
  choices: Record<string, string>;
  money: number;
  wantedLevel: number;
  timeOfDay: TimeOfDay;
  repeatCount: number;
}

export function evaluateDialogueCondition(
  cond: DialogueCondition | undefined,
  ctx: DialogueEvalContext,
  relationshipKey?: string,
): boolean {
  if (!cond) return true;
  const rel = relationshipKey ? (ctx.relationships[relationshipKey] ?? 0) : 0;
  if (cond.minRelationship !== undefined && rel < cond.minRelationship) return false;
  if (cond.maxRelationship !== undefined && rel > cond.maxRelationship) return false;
  if (cond.requiresMissionStep !== undefined) {
    const allowed = Array.isArray(cond.requiresMissionStep)
      ? cond.requiresMissionStep
      : [cond.requiresMissionStep];
    if (!allowed.includes(ctx.missionStepId)) return false;
  }
  if (
    cond.requiresCompletedMission &&
    !ctx.completedMissions.includes(cond.requiresCompletedMission)
  ) {
    return false;
  }
  if (
    cond.requiresChoice &&
    ctx.choices[cond.requiresChoice.key] !== cond.requiresChoice.value
  ) {
    return false;
  }
  if (cond.minRepeatCount !== undefined && ctx.repeatCount < cond.minRepeatCount) return false;
  if (cond.maxRepeatCount !== undefined && ctx.repeatCount > cond.maxRepeatCount) return false;
  if (cond.minMoney !== undefined && ctx.money < cond.minMoney) return false;
  if (cond.minWanted !== undefined && ctx.wantedLevel < cond.minWanted) return false;
  if (cond.timeOfDay && !cond.timeOfDay.includes(ctx.timeOfDay)) return false;
  return true;
}

export function getVisibleDialogueChoices(
  choices: DialogueChoice[] | undefined,
  ctx: DialogueEvalContext,
  relationshipKey?: string,
): DialogueChoice[] {
  if (!choices) return [];
  return choices.filter((c) => evaluateDialogueCondition(c.condition, ctx, relationshipKey));
}

/**
 * Structured, expandable Hindi/Hinglish Dialogue Database (Milestone 3A).
 * Decoupled from UI and mission engine so new conversations & licensed scripts
 * can be dropped in without touching gameplay code.
 */
export const DIALOGUE_DB: Record<string, DialogueTree> = {
  // ---------------------------------------------------------------------------
  // PRIMARY MISSION: A Ledger at the Crossroads (Preserved IDs & Guards)
  // ---------------------------------------------------------------------------
  dlg_chaiwala: {
    id: 'dlg_chaiwala',
    title: 'Roadside Tea Stall',
    npcId: 'npc_chaiwala',
    relationshipKey: 'npc_chaiwala',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'warm',
        voiceLineId: 'vo_pappu_mission_root',
        text: 'Shaam dhal rahi hai, Guddu bhaiya. Chai ubal rahi hai, aur bench ke neeche ek seal-band bazaar ledger kisi ne chhod diya hai — Tripathi haveli gate pe jaana hai. Kya socha hai?',
        choices: [
          {
            id: 'pay_tip',
            label: 'Pay ₹200 for chai and take the ledger quietly',
            sublabel: '-₹200 · +10 Trust · Calm street',
            nextNodeId: 'accepted_calm',
            effect: {
              moneyDelta: -200,
              choiceKey: 'tea_stall_deal',
              choiceValue: 'respectful',
              relationshipDelta: { npcId: 'npc_chaiwala', delta: 10 },
              toast: 'Paid ₹200 for chai and secured the ledger.',
            },
          },
          {
            id: 'negotiate',
            label: 'Ask for delivery fees up front ("Kaam hai, mehnatanah chahiye")',
            sublabel: '+₹500 · Practical move',
            nextNodeId: 'accepted_paid',
            effect: {
              moneyDelta: 500,
              choiceKey: 'tea_stall_deal',
              choiceValue: 'paid',
              relationshipDelta: { npcId: 'npc_chaiwala', delta: 2 },
              toast: 'Negotiated ₹500 courier fee.',
            },
          },
          {
            id: 'intimidate',
            label: 'Warn him sharply to keep your name out of it',
            sublabel: '+1 Wanted · -12 Trust',
            nextNodeId: 'accepted_bold',
            effect: {
              wantedDelta: 1,
              choiceKey: 'tea_stall_deal',
              choiceValue: 'intimidated',
              relationshipDelta: { npcId: 'npc_chaiwala', delta: -12 },
              toast: 'Word spreads down the chowk (+1 Wanted).',
            },
          },
        ],
      },
      accepted_calm: {
        id: 'accepted_calm',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'warm',
        text: 'Sahi samajhdari hai, bhaiya. Tumhari motorcycle bay mein seedhe poorab ki taraf khadi hai. Main road pakdo aur chowk se uttar mud jaana haveli gate ke liye.',
        choices: [{ id: 'done', label: 'Head to the motorcycle', effect: { advanceMissionTo: 'mount_bike' } }],
      },
      accepted_paid: {
        id: 'accepted_paid',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'neutral',
        text: 'Chalo, dhandha to dhandha hota hai Mirzapur mein. Yeh ₹500 advance rakho. Bike pakdo aur Ratan ko ledger seedha gate pe de aana.',
        choices: [{ id: 'done', label: 'Take the ledger and ride out', effect: { advanceMissionTo: 'mount_bike' } }],
      },
      accepted_bold: {
        id: 'accepted_bold',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'wary',
        text: 'Aaram se bhai... meri zubaan band hai. Bas Thana chowk ki taraf nazar rakhna. Tumhari bike wahi bay mein khadi hai.',
        choices: [{ id: 'done', label: 'Leave for the motorcycle', effect: { advanceMissionTo: 'mount_bike' } }],
      },
    },
  },

  dlg_chaiwala_idle: {
    id: 'dlg_chaiwala_idle',
    title: 'Roadside Tea Stall',
    npcId: 'npc_chaiwala',
    relationshipKey: 'npc_chaiwala',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'warm',
        text: 'Arre Guddu bhaiya, ledger to ab tumhare paas hai. Main road se poorab niklo aur haveli gate pe Ratan se mil lo — ya adrak wali chai peeni ho to ruko!',
        choices: [
          {
            id: 'ask_rumor',
            label: 'Ask what the bazaar is talking about today',
            nextNodeId: 'rumor',
            effect: { relationshipDelta: { npcId: 'npc_chaiwala', delta: 2 } },
          },
          { id: 'ok', label: 'Chalta hoon, Pappu bhai' },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'warm',
        text: 'Phir aa gaye? Chai to har waqt taiyaar hai. Town mein aajkal patrol tez hai, zara sambhal ke ghoomna.',
        choices: [
          {
            id: 'buy_chai',
            label: 'Pay ₹20 for a hot cup of chai',
            sublabel: '-₹20 · +8 Health · +4 Trust',
            condition: { minMoney: 20 },
            effect: {
              moneyDelta: -20,
              healthDelta: 8,
              relationshipDelta: { npcId: 'npc_chaiwala', delta: 4 },
              toast: 'Hot masala chai refreshed you (+8 HP).',
            },
          },
          { id: 'ok', label: 'Theek hai, milte hain' },
        ],
      },
      rumor: {
        id: 'rumor',
        speaker: 'Pappu Chaiwala',
        role: 'Tea Stall Owner',
        mood: 'wary',
        text: 'Log keh rahe hain East Godown mein naya maal utra hai, aur Highway Dhabe pe truckers police checking ki baatein kar rahe hain. Chacha Ramu sab jaante hain.',
        choices: [{ id: 'ok', label: 'Kaam ki khabar hai, dhanyavaad' }],
      },
    },
  },

  dlg_haveli_guard: {
    id: 'dlg_haveli_guard',
    title: 'Tripathi Mansion Gate',
    npcId: 'npc_haveli_guard',
    relationshipKey: 'npc_haveli_guard',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Ratan',
        role: 'Haveli Gatekeeper',
        mood: 'stern',
        voiceLineId: 'vo_ratan_gate',
        text: 'Ruko. Gate pe apna kaam batao — suraj dhalne ke baad haveli mein bina bataye koi andar nahi aata.',
        choices: [
          {
            id: 'hand_over',
            label: 'Hand over the sealed ledger respectfully',
            sublabel: 'Clean delivery · +10 Trust',
            nextNodeId: 'clean_done',
            effect: {
              choiceKey: 'haveli_delivery',
              choiceValue: 'respectful',
              unlockCharacter: 'munna',
              relationshipDelta: { npcId: 'npc_haveli_guard', delta: 10 },
              toast: 'Ledger delivered cleanly. Munna Tripathi profile unlocked.',
            },
          },
          {
            id: 'demand_meet',
            label: 'Insist on passing a personal message inside',
            sublabel: '+₹1,000 bonus · +1 Wanted · -8 Trust',
            nextNodeId: 'bold_done',
            effect: {
              moneyDelta: 1000,
              wantedDelta: 1,
              choiceKey: 'haveli_delivery',
              choiceValue: 'bold',
              unlockCharacter: 'munna',
              relationshipDelta: { npcId: 'npc_haveli_guard', delta: -8 },
              toast: 'Earned ₹1,000 bonus. Tension rises at the gate.',
            },
          },
        ],
      },
      clean_done: {
        id: 'clean_done',
        speaker: 'Ratan',
        role: 'Haveli Gatekeeper',
        mood: 'neutral',
        text: 'Achha kiya. Haveli mein tameez yaad rakhi jaati hai. Bazaar mein apne bhai se keh dena, is hafte ka hisaab pakka ho gaya.',
        choices: [{ id: 'return', label: 'Return to Bablu at the bazaar', effect: { advanceMissionTo: 'return_bablu' } }],
      },
      bold_done: {
        id: 'bold_done',
        speaker: 'Ratan',
        role: 'Haveli Gatekeeper',
        mood: 'tense',
        text: 'Himmat badi hai tumhari jo aise baat karte ho. Yeh lifafa rakho — aur yaad rakhna, Thana theek sadak ke us paar hai.',
        choices: [{ id: 'return', label: 'Head back to Bablu at the bazaar', effect: { advanceMissionTo: 'return_bablu' } }],
      },
    },
  },

  dlg_haveli_guard_idle: {
    id: 'dlg_haveli_guard_idle',
    title: 'Tripathi Mansion Gate',
    npcId: 'npc_haveli_guard',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Ratan',
        role: 'Haveli Gatekeeper',
        mood: 'stern',
        text: 'Gate pe abhi tumhare liye kuch nahi hai. Agar bazaar se koi samaan laana tha to pehle Pappu ki chai dukaan dekho.',
        choices: [{ id: 'ok', label: 'Samajh gaya' }],
      },
    },
  },

  dlg_haveli_guard_after: {
    id: 'dlg_haveli_guard_after',
    title: 'Tripathi Mansion Gate',
    npcId: 'npc_haveli_guard',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Ratan',
        role: 'Haveli Gatekeeper',
        mood: 'neutral',
        text: 'Ledger andar pahunch chuka hai. Ab bazaar laut jaao aur apne bhai se baat karo.',
        choices: [{ id: 'ok', label: 'Theek hai' }],
      },
    },
  },

  dlg_bablu: {
    id: 'dlg_bablu',
    title: 'Bazaar Corner',
    npcId: 'npc_bablu',
    relationshipKey: 'npc_bablu',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'neutral',
        text: 'Haveli gate se sahi-salamat aa gaye. Mirzapur mein har chhota kaam ek bada darwaza kholta hai — chalo iska hisaab band karte hain.',
        choices: [
          {
            id: 'finish_mission',
            label: 'Close the ledger and claim the cut',
            sublabel: 'Complete Mission (+₹2,500 · +12 Trust)',
            effect: {
              advanceMissionTo: 'complete',
              choiceKey: 'crossroads_outcome',
              choiceValue: 'completed',
              relationshipDelta: { npcId: 'npc_bablu', delta: 12 },
              toast: 'Mission complete!',
            },
          },
          { id: 'later', label: 'Pehle main sheher ka chakkar laga loon' },
        ],
      },
    },
  },

  dlg_bablu_idle: {
    id: 'dlg_bablu_idle',
    title: 'Bazaar Corner',
    npcId: 'npc_bablu',
    relationshipKey: 'npc_bablu',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'neutral',
        text: 'Pappu chai wale ke paas ledger wala kaam abhi baaki hai, bhaiya. Sadak paar karo aur pehle usse baat kar lo.',
        choices: [
          { id: 'plan', label: 'Ask Bablu for advice on the town', nextNodeId: 'advice' },
          { id: 'ok', label: 'Abhi jaata hoon' },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'neutral',
        text: 'Dimaag thanda rakho, Guddu. Jaldi ka kaam sirf nuksaan karwata hai — pehle chai stall wala kaam niptaao.',
        choices: [{ id: 'ok', label: 'Theek hai bhai' }],
      },
      advice: {
        id: 'advice',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'warm',
        text: 'Main chowk ke bahar Highway, Mohalla, Industrial Yards aur Ghat tak sab jud chuka hai. Har jagah logon se bana ke rakho — kal wahi log kaam aayenge.',
        choices: [{ id: 'ok', label: 'Baat sahi hai teri' }],
      },
    },
  },

  dlg_bablu_after: {
    id: 'dlg_bablu_after',
    title: 'Bazaar Corner',
    npcId: 'npc_bablu',
    relationshipKey: 'npc_bablu',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'warm',
        text: 'Aaj ki raat ka hisaab saaf hai. Bike taiyaar rakhna — Mirzapur mein pehle ehsaan ke peeche hamesha bada kaam chhupa hota hai.',
        choices: [
          {
            id: 'ask_next',
            label: 'Ask who we should meet next',
            nextNodeId: 'next_contacts',
            effect: { relationshipDelta: { npcId: 'npc_bablu', delta: 4 } },
          },
          { id: 'ok', label: 'Nazar rakhunga road pe' },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'neutral',
        text: 'Sab theek chal raha hai? Estate ke bahar Kaleen Bhaiya se bina tayyari mat ulajhna, aur Godown mein Maqbool se izzat se baat karna.',
        choices: [{ id: 'ok', label: 'Yaad rakhunga' }],
      },
      next_contacts: {
        id: 'next_contacts',
        speaker: 'Bablu Pandit',
        role: 'Brother · Strategist',
        mood: 'neutral',
        text: 'East Godown mein Maqbool, Highway Garage pe Ustad Salim, aur District Thana mein Inspector Maurya — in teenon se dosti badi kaam ki hogi.',
        choices: [{ id: 'ok', label: 'Milta hoon unse' }],
      },
    },
  },

  // ---------------------------------------------------------------------------
  // IMPORTANT STORY CHARACTERS (Kaleen, Munna, Guddu, Golu, Sweety, Maqbool,
  // Inspector Maurya, Ustad Salim, Chacha Ramu)
  // ---------------------------------------------------------------------------
  dlg_kaleen: {
    id: 'dlg_kaleen',
    title: 'Tripathi Estate · Kaleen Bhaiya',
    npcId: 'npc_estate_kaleen_ext',
    relationshipKey: 'npc_kaleen',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'stern',
        voiceLineId: 'vo_kaleen_intro',
        text: 'Baitho mat, suno. Mirzapur mein awaaz se nahi, sabr aur hisaab se raj hota hai. Tumhare baare mein gate se khabar mili hai — irada kya hai?',
        choices: [
          {
            id: 'respect',
            label: 'Speak calmly and show discipline ("Sirf kaam se matlab hai")',
            sublabel: '+12 Respect with Tripathi Estate',
            nextNodeId: 'impressed',
            effect: {
              relationshipDelta: { npcId: 'npc_kaleen', delta: 12 },
              choiceKey: 'kaleen_impression',
              choiceValue: 'disciplined',
              toast: 'Kaleen Bhaiya respects your composure.',
            },
          },
          {
            id: 'ambitious',
            label: 'Say Mirzapur has room for bigger players',
            sublabel: '+5 Respect · Raises eyebrow',
            nextNodeId: 'ambition_reply',
            effect: {
              relationshipDelta: { npcId: 'npc_kaleen', delta: 5 },
              choiceKey: 'kaleen_impression',
              choiceValue: 'ambitious',
              toast: 'Kaleen Bhaiya notes your ambition.',
            },
          },
          {
            id: 'ask_carpet',
            label: 'Ask about the carpet godowns out east',
            condition: { minRelationship: 0 },
            nextNodeId: 'business',
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'neutral',
        text: 'Phir aaye ho? Yaad rakhna — shor karne wale jaldi thak jaate hain. Kaam karo aur nazar neeche rakho.',
        choices: [
          {
            id: 'ally_line',
            label: 'Ask if the estate needs an errand handled',
            sublabel: 'Trusted (+10 Rep required)',
            condition: { minRelationship: 10 },
            nextNodeId: 'trusted_note',
          },
          { id: 'leave', label: 'Ji, chalta hoon' },
        ],
      },
      impressed: {
        id: 'impressed',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'neutral',
        text: 'Achhi baat hai. Is sheher mein dimaag se chalne wale kam milte hain. Maqbool se Godown mein mil lena — badi baatein waqt aane pe hoti hain.',
        choices: [{ id: 'ok', label: 'Samajh gaya' }],
      },
      ambition_reply: {
        id: 'ambition_reply',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'tense',
        text: 'Sapne dekhna accha hai. Bas yeh yaad rakhna ki zameen kiske naam ki hai.',
        choices: [{ id: 'ok', label: 'Nazar rakhenge' }],
      },
      business: {
        id: 'business',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'neutral',
        text: 'Kalin aur business dono mein dhage ka khel hota hai. Ek dhaga kheencha to poora jaal hil jaata hai.',
        choices: [{ id: 'ok', label: 'Baat samajh aayi' }],
      },
      trusted_note: {
        id: 'trusted_note',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'warm',
        text: 'Abhi sheher mein shaanti rakho. Jab sahi waqt aayega, sandesa khud pahunch jaayega.',
        choices: [{ id: 'ok', label: 'Intezaar rahega' }],
      },
    },
  },

  dlg_munna: {
    id: 'dlg_munna',
    title: 'Inside the Courtyard',
    npcId: 'npc_munna',
    relationshipKey: 'npc_munna',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Munna Tripathi',
        role: 'Heir · Tripathi Estate',
        mood: 'tense',
        voiceLineId: 'vo_munna_intro',
        text: 'Accha to tum hi ho jo poora sheher bike pe naapte ghoom rahe ho? Hamaare gate ke aas-paas speed halka rakhna — Mirzapur sab yaad rakhta hai.',
        choices: [
          {
            id: 'nod',
            label: 'Keep it respectful and step back',
            sublabel: '+8 Trust with Munna',
            effect: {
              choiceKey: 'munna_first_impression',
              choiceValue: 'measured',
              relationshipDelta: { npcId: 'npc_munna', delta: 8 },
              toast: 'Munna nods briefly.',
            },
          },
          {
            id: 'challenge',
            label: 'Hold his gaze without flinching',
            sublabel: '+1 Wanted · -12 Trust',
            effect: {
              choiceKey: 'munna_first_impression',
              choiceValue: 'defiant',
              wantedDelta: 1,
              relationshipDelta: { npcId: 'npc_munna', delta: -12 },
              toast: 'A tense silence falls over the courtyard.',
            },
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Munna Tripathi',
        role: 'Heir · Tripathi Estate',
        mood: 'stern',
        text: 'Ab kya chahiye? Yaad rakhna, is kursi pe nazar bahut log rakhte hain, baithne ka haq sabko nahi milta.',
        choices: [
          {
            id: 'flatter',
            label: 'Acknowledge his sway over the chowk',
            condition: { maxRelationship: 5 },
            effect: { relationshipDelta: { npcId: 'npc_munna', delta: 5 }, toast: 'Munna smirks.' },
          },
          { id: 'back', label: 'Chalta hoon' },
        ],
      },
    },
  },

  dlg_guddu: {
    id: 'dlg_guddu',
    title: 'Ghat Overlook · Guddu',
    npcId: 'npc_river_guddu_friend',
    relationshipKey: 'npc_guddu',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Guddu Pandit',
        role: 'Brother · Riverfront',
        mood: 'warm',
        text: 'Yahan Ganga ki hawa dekhi? Jab duniya neeche dikhane lage na, tab yahan aake sirf ek baat yaad rakhni chahiye — jhukna nahi hai.',
        choices: [
          {
            id: 'agree',
            label: 'Back him up ("Saath milke bada naam banayenge")',
            sublabel: '+10 Brotherhood',
            effect: {
              relationshipDelta: { npcId: 'npc_guddu', delta: 10 },
              toast: 'Bond with Guddu strengthened.',
            },
          },
          {
            id: 'caution',
            label: 'Remind him Bablu wants everyone safe',
            nextNodeId: 'bablu_reply',
            effect: { relationshipDelta: { npcId: 'npc_guddu', delta: 4 } },
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Guddu Pandit',
        role: 'Brother · Riverfront',
        mood: 'neutral',
        text: 'Kya khabar hai town se? Gym jaane ka time ho raha hai, par agar koi kaam ho to seedha bolna.',
        choices: [{ id: 'ok', label: 'Sab set hai bhai' }],
      },
      bablu_reply: {
        id: 'bablu_reply',
        speaker: 'Guddu Pandit',
        role: 'Brother · Riverfront',
        mood: 'warm',
        text: 'Bablu sahi kehta hai hamesha. Wo dimaag hai, aur main takat — dono mil jaayein to khel hi palat jaata hai.',
        choices: [{ id: 'ok', label: 'Pakka bhai' }],
      },
    },
  },

  dlg_golu: {
    id: 'dlg_golu',
    title: 'Bazaar · Golu Gupta',
    npcId: 'npc_golu',
    relationshipKey: 'npc_golu',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Golu Gupta',
        role: 'College Student',
        mood: 'amused',
        text: 'Oh hello! Tum logon ka bazaar mein phir chakkar lag gaya? College ke election ke chakkar mein aadha sheher pagal ho rakha hai.',
        choices: [
          {
            id: 'support',
            label: 'Support her standing up to bullies',
            sublabel: '+10 Trust',
            nextNodeId: 'golu_happy',
            effect: { relationshipDelta: { npcId: 'npc_golu', delta: 10 }, toast: 'Golu respects your straight talk.' },
          },
          {
            id: 'joke',
            label: 'Ask about Sweety and Bablu',
            nextNodeId: 'golu_tease',
            effect: { relationshipDelta: { npcId: 'npc_golu', delta: 4 } },
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Golu Gupta',
        role: 'College Student',
        mood: 'neutral',
        text: 'Batao, koi naya kaand hua hai ya sirf ghoom rahe ho? Agar Sweety se baat karni ho to bagal mein hi hai.',
        choices: [{ id: 'ok', label: 'Bas haal-chaal lene aaya tha' }],
      },
      golu_happy: {
        id: 'golu_happy',
        speaker: 'Golu Gupta',
        role: 'College Student',
        mood: 'warm',
        text: 'Good! Darne wale to har gali mein mil jaate hain. Seedhi baat karne walon ki hi izzat hai.',
        choices: [{ id: 'ok', label: 'Sahi kaha' }],
      },
      golu_tease: {
        id: 'golu_tease',
        speaker: 'Golu Gupta',
        role: 'College Student',
        mood: 'amused',
        text: 'Haha, didi aur Bablu dono sharmate hain par sab samajh aata hai. Apne bhai ko bolna zyada kitaabon mein na khoye!',
        choices: [{ id: 'ok', label: 'Zaroor bolunga' }],
      },
    },
  },

  dlg_sweety: {
    id: 'dlg_sweety',
    title: 'Bazaar · Sweety Gupta',
    npcId: 'npc_sweety',
    relationshipKey: 'npc_sweety',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Sweety Gupta',
        role: 'College Student',
        mood: 'warm',
        text: 'Namaste. Dekh ke bike chalaya karo main road pe — yahan sabko jaldi hai par dhyan koi nahi rakhta.',
        choices: [
          {
            id: 'polite',
            label: 'Promise to ride safely and stay out of trouble',
            sublabel: '+10 Trust',
            effect: { relationshipDelta: { npcId: 'npc_sweety', delta: 10 }, toast: 'Sweety smiles warmly.' },
          },
          {
            id: 'ask_bablu',
            label: 'Tell her Bablu says hi',
            nextNodeId: 'sweety_smile',
            effect: { relationshipDelta: { npcId: 'npc_sweety', delta: 8 } },
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Sweety Gupta',
        role: 'College Student',
        mood: 'warm',
        text: 'Sab theek hai na? Mirzapur ke maahaul mein apno ka dhyan rakhna sabse zaroori hai.',
        choices: [{ id: 'ok', label: 'Haan, bilkul' }],
      },
      sweety_smile: {
        id: 'sweety_smile',
        speaker: 'Sweety Gupta',
        role: 'College Student',
        mood: 'amused',
        text: 'Unko bhi meri taraf se kehna... padhai ke saath chai peena mat bhoolein!',
        choices: [{ id: 'ok', label: 'Pahuncha doonga message' }],
      },
    },
  },

  dlg_maqbool: {
    id: 'dlg_maqbool',
    title: 'East Godown · Maqbool',
    npcId: 'npc_ind_maqbool',
    relationshipKey: 'npc_maqbool',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Maqbool',
        role: 'Godown Foreman',
        mood: 'stern',
        text: 'Yahan bina kaam ke koi khada nahi rehta. Bolo, Tripathi ji ne bheja hai ya khud rasta bhatak gaye?',
        choices: [
          {
            id: 'direct',
            label: 'Speak plainly ("Kaam aur izzat dono samajhta hoon")',
            sublabel: '+10 Respect',
            nextNodeId: 'maqbool_nod',
            effect: { relationshipDelta: { npcId: 'npc_maqbool', delta: 10 }, toast: 'Maqbool respects your directness.' },
          },
          {
            id: 'ask_yard',
            label: 'Ask about the trucks leaving for the highway',
            nextNodeId: 'yard_info',
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Maqbool',
        role: 'Godown Foreman',
        mood: 'neutral',
        text: 'Maal time pe nikal raha hai. Zyada shor karoge to police se pehle meri nazar padegi.',
        choices: [{ id: 'ok', label: 'Dhyan rahega' }],
      },
      maqbool_nod: {
        id: 'maqbool_nod',
        speaker: 'Maqbool',
        role: 'Godown Foreman',
        mood: 'neutral',
        text: 'Theek hai. Kam bolne wale log mujhe pasand hain. East Godown ka darwaza jab kaam ho tab khula hai.',
        choices: [{ id: 'ok', label: 'Shukriya' }],
      },
      yard_info: {
        id: 'yard_info',
        speaker: 'Maqbool',
        role: 'Godown Foreman',
        mood: 'wary',
        text: 'Truck raat ko dhabon se hokar nikalte hain. Isse zyada puchhna sehat ke liye theek nahi.',
        choices: [{ id: 'ok', label: 'Samajh gaya' }],
      },
    },
  },

  dlg_maurya: {
    id: 'dlg_maurya',
    title: 'District Police HQ · Inspector Maurya',
    npcId: 'npc_admin_maurya',
    relationshipKey: 'npc_maurya',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Inspector Maurya',
        role: 'Station Officer',
        mood: 'stern',
        voiceLineId: 'vo_maurya_intro',
        text: 'Mirzapur mein naye chehre pe nazar turant padti hai. Bolo, shikayat likhwane aaye ho ya sirf Thana dekhne?',
        choices: [
          {
            id: 'cooperate',
            label: 'Speak politely and respect the uniform',
            sublabel: '+8 Standing with Police',
            effect: { relationshipDelta: { npcId: 'npc_maurya', delta: 8 }, toast: 'Inspector Maurya nods approvingly.' },
          },
          {
            id: 'clear_case',
            label: 'Settle pending minor complaints (₹600)',
            sublabel: 'Clears Wanted · -₹600',
            condition: { minWanted: 1, minMoney: 600 },
            effect: {
              moneyDelta: -600,
              wantedDelta: -5,
              toast: 'Pending complaints cleared at District HQ.',
            },
          },
          {
            id: 'leave',
            label: 'Bas salaam karne aaya tha, Inspector sahab',
          },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Inspector Maurya',
        role: 'Station Officer',
        mood: 'neutral',
        text: 'Sadak pe tameez se raho to mera aur tumhara dono ka din accha katega. Wanted badha to patrol seedha rokegi.',
        choices: [
          {
            id: 'clear_case_r',
            label: 'Pay ₹600 fine to clear Wanted stars',
            condition: { minWanted: 1, minMoney: 600 },
            effect: { moneyDelta: -600, wantedDelta: -5, toast: 'Wanted level cleared.' },
          },
          { id: 'ok', label: 'Theek hai sir' },
        ],
      },
    },
  },

  dlg_salim: {
    id: 'dlg_salim',
    title: 'Highway Motor Garage · Ustad Salim',
    npcId: 'npc_hwy_salim',
    relationshipKey: 'npc_salim',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Ustad Salim',
        role: 'Head Mechanic',
        mood: 'warm',
        text: 'Arre bhai, highway pe dhool bahut hai. Apni motorcycle check karwani hai kya? Engine ki aawaz sun ke hi haal bata doonga.',
        choices: [
          {
            id: 'tune_up',
            label: 'Quick tune-up & oil check (₹150)',
            sublabel: '-₹150 · Full Health refresh · +8 Trust',
            condition: { minMoney: 150 },
            effect: {
              moneyDelta: -150,
              healthDelta: 25,
              relationshipDelta: { npcId: 'npc_salim', delta: 8 },
              toast: 'Ustad Salim tuned your gear and shared cold water (+25 HP).',
            },
          },
          { id: 'chat', label: 'Ask about the highway route at night', nextNodeId: 'highway_tip' },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Ustad Salim',
        role: 'Head Mechanic',
        mood: 'warm',
        text: 'Phir se break maare bina mod liya kya? Koi dikkat ho to andar garage bay mein aa jaana.',
        choices: [
          {
            id: 'tune_up_r',
            label: 'Oil & tune-up (₹150)',
            condition: { minMoney: 150 },
            effect: { moneyDelta: -150, healthDelta: 20, toast: 'Quick service complete (+20 HP).' },
          },
          { id: 'ok', label: 'Shukriya Ustad' },
        ],
      },
      highway_tip: {
        id: 'highway_tip',
        speaker: 'Ustad Salim',
        role: 'Head Mechanic',
        mood: 'neutral',
        text: 'Raat ko dhabon ke paas SI Vijay ki gasht chalti hai, aur aage pul ke baad ghat ka rasta seedha neeche utarta hai.',
        choices: [{ id: 'ok', label: 'Kaam ki baat hai' }],
      },
    },
  },

  dlg_ramu: {
    id: 'dlg_ramu',
    title: 'Sher-e-Purvanchal Dhaba · Chacha Ramu',
    npcId: 'npc_hwy_ramu',
    relationshipKey: 'npc_ramu',
    startNodeId: 'root',
    repeatStartNodeId: 'repeat',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Chacha Ramu',
        role: 'Dhaba Owner',
        mood: 'warm',
        text: 'Aao beta, baitho! Garma-garam tandoori roti aur dal tadka taiyaar hai. Lamba safar karke aaye lagte ho.',
        choices: [
          {
            id: 'eat_meal',
            label: 'Order a full dhaba thali (₹80)',
            sublabel: '-₹80 · +35 Health · +6 Trust',
            condition: { minMoney: 80 },
            effect: {
              moneyDelta: -80,
              healthDelta: 35,
              relationshipDelta: { npcId: 'npc_ramu', delta: 6 },
              toast: 'Enjoyed Chacha Ramu’s hot thali (+35 HP).',
            },
          },
          { id: 'ask_news', label: 'Ask for highway rumors', nextNodeId: 'ramu_news' },
        ],
      },
      repeat: {
        id: 'repeat',
        speaker: 'Chacha Ramu',
        role: 'Dhaba Owner',
        mood: 'warm',
        text: 'Phir bhookh lag gayi beta? Chacha ka tandoor hamesha chalta hai!',
        choices: [
          {
            id: 'eat_meal_r',
            label: 'Full dhaba thali (₹80)',
            condition: { minMoney: 80 },
            effect: { moneyDelta: -80, healthDelta: 35, toast: 'Hearty meal restored +35 HP.' },
          },
          { id: 'ok', label: 'Bas milne aaya tha Chacha' },
        ],
      },
      ramu_news: {
        id: 'ramu_news',
        speaker: 'Chacha Ramu',
        role: 'Dhaba Owner',
        mood: 'neutral',
        text: 'Truck wale bol rahe the ki raat ko East Godown se riverfront tak kaafi aana-jaana badha hai. Sambhal ke rehna beta.',
        choices: [{ id: 'ok', label: 'Shukriya Chacha' }],
      },
    },
  },

  dlg_constable: {
    id: 'dlg_constable',
    title: 'Outside Mirzapur Thana',
    npcId: 'npc_constable',
    relationshipKey: 'npc_constable',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Constable Verma',
        role: 'Mirzapur Police Station',
        mood: 'stern',
        text: 'Main road pe halla kam rakho, bhaiya. Raat ki gasht se pehle hi Thana mein kaafi kagaz jama ho chuke hain.',
        choices: [
          {
            id: 'clear_wanted',
            label: 'Offer ₹500 to smooth over minor complaints',
            sublabel: 'Clears Wanted Level · -₹500',
            effect: {
              moneyDelta: -500,
              wantedDelta: -5,
              toast: 'Wanted level cleared.',
            },
          },
          { id: 'move_on', label: 'Namaste karke aage badho' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------------------
  // CONTEXTUAL ROLE POOLS (District NPCs — Zero Clones)
  // ---------------------------------------------------------------------------
  dlg_ambient_tea: {
    id: 'dlg_ambient_tea',
    title: 'Chai Adda',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Local Regular',
        role: 'Tea Stall Customer',
        mood: 'warm',
        text: 'Arre bhaiya, aajki chai mein adrak tez hai! Sheher mein kuch na kuch chal hi raha hai — tum apni bike sambhal ke chalao.',
        choices: [{ id: 'ok', label: 'Bilkul sahi kaha' }],
      },
    },
  },

  dlg_ambient_shop: {
    id: 'dlg_ambient_shop',
    title: 'Local Shop',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Shopkeeper',
        role: 'Merchant',
        mood: 'neutral',
        text: 'Haan bhaiya, kaam-dhandha sab chal raha hai. Subah bheed kam hoti hai, shaam ko poora chowk bhar jaata hai.',
        choices: [{ id: 'ok', label: 'Achha, chalta hoon' }],
      },
    },
  },

  dlg_ambient_local: {
    id: 'dlg_ambient_local',
    title: 'Mirzapur Resident',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Town Resident',
        role: 'Local',
        mood: 'neutral',
        text: 'Is mohalle mein sab ek-doosre ko pehchante hain. Shaanti se raho to har koi madad karta hai.',
        choices: [{ id: 'ok', label: 'Dhanyavaad' }],
      },
    },
  },

  dlg_ambient_elder: {
    id: 'dlg_ambient_elder',
    title: 'Elders’ Corner',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Elder',
        role: 'Senior Resident',
        mood: 'warm',
        text: 'Beta, gussa aur tezi dono umar ke saath aate hain, par samajhdari mehnat se milti hai. Apna rasta khud banao.',
        choices: [{ id: 'ok', label: 'Pranam' }],
      },
    },
  },

  dlg_ambient_worker: {
    id: 'dlg_ambient_worker',
    title: 'Work Yard',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Yard Worker',
        role: 'Labourer',
        mood: 'neutral',
        text: 'Dhoop tez hai bhaiya, shaam tak truck khali karna hai. Aaram se nikal jaao side se.',
        choices: [{ id: 'ok', label: 'Theek hai' }],
      },
    },
  },

  dlg_ambient_driver: {
    id: 'dlg_ambient_driver',
    title: 'Road Talk',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Driver',
        role: 'Commercial Driver',
        mood: 'neutral',
        text: 'Poora din sadak pe nikal jaata hai. Highway ke aage pul khula hai, aur dhabe pe chai sabse badhiya milti hai.',
        choices: [{ id: 'ok', label: 'Shukriya' }],
      },
    },
  },

  ...Object.fromEntries(neighbours.map(([,,,speaker,role,,,,text,reply])=>{
    const id='local_'+speaker;
    return [id,{id,title:role,startNodeId:'root',nodes:{
      root:{id:'root',speaker,role,mood:'warm',text,choices:[{id:'more',label:'Aur bataiye',nextNodeId:'more'},{id:'bye',label:'Phir milenge'}]},
      more:{id:'more',speaker,role,mood:'warm',text:reply,choices:[{id:'bye',label:'Namaste'}]},
    }}];
  })),
  dlg_ambient_villager: {
    id: 'dlg_ambient_villager',
    title: 'Village Talk',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Villager',
        role: 'Rural Resident',
        mood: 'warm',
        text: 'Sheher ke shor se door yahan kheton ki hawa milti hai. Samay mile to Ganga ghat ki taraf zaroor jaana.',
        choices: [{ id: 'ok', label: 'Zaroor' }],
      },
    },
  },

  dlg_ambient_guard: {
    id: 'dlg_ambient_guard',
    title: 'Restricted Post',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Guard',
        role: 'Security',
        mood: 'stern',
        text: 'Yahan duty pe hain. Bina wajah bheed mat lagao aur apna raasta pakdo.',
        choices: [{ id: 'ok', label: 'Samajh gaya' }],
      },
    },
  },

  dlg_ambient_police: {
    id: 'dlg_ambient_police',
    title: 'Patrol Duty',
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Police Officer',
        role: 'Patrol',
        mood: 'stern',
        text: 'Gasht chal rahi hai. Sadak pe koi lafda ya tez driving dekhi to seedha Thana le jayenge.',
        choices: [{ id: 'ok', label: 'Theek hai sir' }],
      },
    },
  },
};
