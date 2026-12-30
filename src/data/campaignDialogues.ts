import type { DialogueTree } from '../types/game';

/**
 * Original Hinglish/Hindi story-mission dialogue trees for Act 1–4 pivotal choices.
 * Integrated into DIALOGUE_TREES without overwriting existing Milestone 3A ambient/NPC trees.
 */
export const CAMPAIGN_DIALOGUES: Record<string, DialogueTree> = {
  dlg_m02_golu: {
    id: 'dlg_m02_golu',
    title: 'Shadows in the Bazaar — Golu',
    startNodeId: 'root',
    npcId: 'npc_golu',
    relationshipKey: 'npc_golu',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Golu Gupta',
        role: 'College Student · Bazaar',
        mood: 'wary',
        text: 'Bhai, pichli gali mein do anjaan ladke sweet shop ke paas chakkar kaat rahe the. Ek ke haath se chitthi jaisi koi parchi giri hai—dekhiye kya chakkar hai.',
        choices: [
          {
            id: 'check_it',
            label: 'Main dekh leta hoon — tum market mein raho.',
            sublabel: '+Trust · Advance',
            effect: {
              relationshipDelta: { npcId: 'npc_golu', delta: 8 },
              advanceMissionTo: 'inspect_slip',
              toast: 'Check the dropped receipt behind the bazaar stall.',
            },
          },
          {
            id: 'ask_more',
            label: 'Unka chehra ya gaadi yaad hai?',
            nextNodeId: 'detail',
          },
        ],
      },
      detail: {
        id: 'detail',
        speaker: 'Golu Gupta',
        role: 'College Student · Bazaar',
        mood: 'tense',
        text: 'Haveli ke gate par jo gaadi dikhti thi, wahi kaali SUV east road par khadi thi. Parchi dekhenge to sab saaf ho jaayega.',
        choices: [
          {
            id: 'go_inspect',
            label: 'Theek hai, main parchi check karta hoon.',
            effect: {
              relationshipDelta: { npcId: 'npc_golu', delta: 6 },
              advanceMissionTo: 'inspect_slip',
            },
          },
        ],
      },
    },
  },

  dlg_m02_sweety: {
    id: 'dlg_m02_sweety',
    title: 'Shadows in the Bazaar — Sweety',
    startNodeId: 'root',
    npcId: 'npc_sweety',
    relationshipKey: 'npc_sweety',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Sweety Gupta',
        role: 'College Student · Market',
        mood: 'stern',
        text: 'Aap log itni shaanti se mat ghoomiye. Agar haveli wale naam pooch rahe hain, to baat chhoti nahi hai.',
        choices: [
          {
            id: 'reassure',
            label: 'Fikar mat karo Sweety, main chowk ka kona dekh kar aata hoon.',
            sublabel: '+Trust · Advance',
            effect: {
              relationshipDelta: { npcId: 'npc_sweety', delta: 10 },
              advanceMissionTo: 'clear_corner',
              toast: 'Check the east chowk intersection.',
            },
          },
          {
            id: 'defiant',
            label: 'Mirzapur mein dar ke rehne se kaam nahi chalta.',
            sublabel: '+Bold · Advance',
            effect: {
              relationshipDelta: { npcId: 'npc_sweety', delta: 4 },
              choiceKey: 'sweety_tone',
              choiceValue: 'bold',
              advanceMissionTo: 'clear_corner',
            },
          },
        ],
      },
    },
  },

  dlg_m03_kaleen: {
    id: 'dlg_m03_kaleen',
    title: 'The Estate Summons — Kaleen Bhaiya',
    startNodeId: 'root',
    npcId: 'npc_estate_kaleen_ext',
    relationshipKey: 'npc_kaleen',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'stern',
        text: 'Chowk se khabar aati hai ki tum dono kaam seedha karte ho—aur shor kam karte ho. Is sheher mein sirf wahi tikta hai jiska bharosa wazni ho. Bolo, kiske saath khade ho?',
        choices: [
          {
            id: 'pact_loyal',
            label: 'Haveli ka kaam hamari zimmedari hai, Bhaiya.',
            sublabel: '+Tripathi Rep · Loyal Path',
            effect: {
              choiceKey: 'kaleen_pact',
              choiceValue: 'loyal',
              storyFlag: 'kaleen_trusted',
              relationshipDelta: { npcId: 'npc_kaleen', delta: 18 },
              reputationDelta: { tripathi: 18, police: -6 },
              advanceMissionTo: 'return_chowk',
              toast: 'Kaleen Bhaiya nods. Return to Main Chowk.',
            },
          },
          {
            id: 'pact_cautious',
            label: 'Kaam dekhunga, par apna rasta alag rakhunga.',
            sublabel: 'Balanced · Neutral Path',
            effect: {
              choiceKey: 'kaleen_pact',
              choiceValue: 'cautious',
              relationshipDelta: { npcId: 'npc_kaleen', delta: 4 },
              reputationDelta: { local_bazaar: 10 },
              advanceMissionTo: 'return_chowk',
              toast: 'You kept your distance. Return to Main Chowk.',
            },
          },
          {
            id: 'pact_defiant',
            label: 'Hum kisi ke darbar ke aadmi nahi hain.',
            sublabel: '-Tripathi Rep · Independent Path',
            effect: {
              choiceKey: 'kaleen_pact',
              choiceValue: 'defiant',
              relationshipDelta: { npcId: 'npc_kaleen', delta: -15 },
              reputationDelta: { tripathi: -16, shukla: 12 },
              districtHostilityDelta: { districtId: 'tripathi_estate', delta: 18 },
              advanceMissionTo: 'return_chowk',
              toast: 'Tension rises at the Estate! Leave for Main Chowk.',
            },
          },
        ],
      },
    },
  },

  dlg_m04_maqbool: {
    id: 'dlg_m04_maqbool',
    title: 'Iron & Brass — Maqbool',
    startNodeId: 'root',
    npcId: 'npc_ind_maqbool',
    relationshipKey: 'npc_maqbool',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Maqbool',
        role: 'Foreman · East Godown',
        mood: 'tense',
        text: 'Do peti peetal ke maal ka hisaab gadbad hai. Andar yard se signed manifest uthao aur sidha Bablu ke paas chowk pahunchao—waqt kam hai.',
        choices: [
          {
            id: 'accept',
            label: 'Samajh gaya. Manifest utha kar nikalta hoon.',
            effect: {
              relationshipDelta: { npcId: 'npc_maqbool', delta: 8 },
              advanceMissionTo: 'inspect_crates',
              toast: 'Collect the manifest crate in the industrial yard.',
            },
          },
        ],
      },
    },
  },

  dlg_m05_maurya: {
    id: 'dlg_m05_maurya',
    title: 'Inspector’s Ledger — Inspector Maurya',
    startNodeId: 'root',
    npcId: 'npc_admin_maurya',
    relationshipKey: 'npc_maurya',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Inspector Maurya',
        role: 'Station Officer · Kotwali Thana',
        mood: 'stern',
        text: 'Suno ladke—east godown aur haveli ke beech ki daud mujhe sab dikh rahi hai. Ya to asli ledger mera haath do, ya apna naam files mein likhwa lo.',
        choices: [
          {
            id: 'cooperate',
            label: 'Agar sheher shant rahega, to main khabar deta rahunga.',
            sublabel: '+Police Rep · Law Path',
            effect: {
              choiceKey: 'maurya_deal',
              choiceValue: 'cooperate',
              storyFlag: 'maurya_informant',
              relationshipDelta: { npcId: 'npc_maurya', delta: 20 },
              reputationDelta: { police: 20, tripathi: -10 },
              advanceMissionTo: 'clear_heat',
              toast: 'Inspector Maurya notes your cooperation.',
            },
          },
          {
            id: 'stall',
            label: 'Mujhe koi ledger nahi pata, Sahab.',
            sublabel: 'Neutral · Low Profile',
            effect: {
              choiceKey: 'maurya_deal',
              choiceValue: 'stall',
              relationshipDelta: { npcId: 'npc_maurya', delta: 0 },
              advanceMissionTo: 'clear_heat',
              toast: 'You stayed silent and slipped out of Thana.',
            },
          },
          {
            id: 'refuse',
            label: 'Mirzapur mein kaagaz se pehle izzat bolti hai.',
            sublabel: '+Wanted Heat · Defiant Path',
            effect: {
              choiceKey: 'maurya_deal',
              choiceValue: 'refuse',
              wantedDelta: 1,
              relationshipDelta: { npcId: 'npc_maurya', delta: -18 },
              reputationDelta: { police: -20, tripathi: 10 },
              advanceMissionTo: 'clear_heat',
              toast: 'Maurya radios patrol units! Lose police attention.',
            },
          },
        ],
      },
    },
  },

  dlg_m20_allegiance: {
    id: 'dlg_m20_allegiance',
    title: 'Lines in the Red Dust',
    startNodeId: 'root',
    npcId: 'npc_estate_kaleen_ext',
    relationshipKey: 'npc_kaleen',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'tense',
        text: 'Munna ki galti ke baad ab sab saaf hona chahiye. Is khel mein ab sirf teen raste hain—batao kaunsa chun rahe ho?',
        choices: [
          {
            id: 'crown',
            label: 'Tripathi Estate ke saath aakhir tak.',
            sublabel: 'Tripathi Successor Path',
            effect: {
              choiceKey: 'campaign_allegiance',
              choiceValue: 'tripathi_crown',
              reputationDelta: { tripathi: 30, police: -15 },
              relationshipDelta: { npcId: 'npc_kaleen', delta: 22 },
              advanceMissionTo: 'complete',
            },
          },
          {
            id: 'indep',
            label: 'Ab Mirzapur humare naam se chalega.',
            sublabel: 'Independent Rise Path',
            effect: {
              choiceKey: 'campaign_allegiance',
              choiceValue: 'independent_rise',
              reputationDelta: { tripathi: -15, local_bazaar: 24 },
              relationshipDelta: { npcId: 'npc_bablu', delta: 22 },
              advanceMissionTo: 'complete',
            },
          },
          {
            id: 'law',
            label: 'Saara khel Kotwali aur kanoon ke aage khulega.',
            sublabel: 'Reckoning & Law Path',
            effect: {
              choiceKey: 'campaign_allegiance',
              choiceValue: 'law_order',
              reputationDelta: { police: 32, tripathi: -24, civilian: 20 },
              relationshipDelta: { npcId: 'npc_maurya', delta: 24 },
              advanceMissionTo: 'complete',
            },
          },
        ],
      },
    },
  },

  dlg_m26_finale: {
    id: 'dlg_m26_finale',
    title: 'Crown of Purvanchal — Finale',
    startNodeId: 'root',
    npcId: 'npc_estate_kaleen_ext',
    relationshipKey: 'npc_kaleen',
    nodes: {
      root: {
        id: 'root',
        speaker: 'Kaleen Bhaiya',
        role: 'Patriarch · Tripathi Estate',
        mood: 'stern',
        text: 'Asli ledger tumhare haath mein hai. Aaj ka ek faisla tay karega ki kal subah Mirzapur ke chowk par kiska naam goonjega.',
        choices: [
          {
            id: 'deliver_kaleen',
            label: 'Ledger haveli ke hawale karo.',
            sublabel: 'Crown of Mirzapur Ending',
            effect: {
              choiceKey: 'final_ledger',
              choiceValue: 'deliver_kaleen',
              reputationDelta: { tripathi: 40 },
              advanceMissionTo: 'complete',
            },
          },
          {
            id: 'burn_ledger',
            label: 'Ledger jala do — ab naya daur shuru hoga.',
            sublabel: 'Independent Kingpin Ending',
            effect: {
              choiceKey: 'final_ledger',
              choiceValue: 'burn_ledger',
              reputationDelta: { local_bazaar: 30, tripathi: -20 },
              advanceMissionTo: 'complete',
            },
          },
          {
            id: 'hand_to_maurya',
            label: 'Ledger seedha Inspector Maurya aur court ko bhejo.',
            sublabel: 'Dawn Over the Ghats Ending',
            effect: {
              choiceKey: 'final_ledger',
              choiceValue: 'hand_to_maurya',
              reputationDelta: { police: 40, civilian: 30, tripathi: -30 },
              advanceMissionTo: 'complete',
            },
          },
        ],
      },
    },
  },
};
