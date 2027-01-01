/**
 * Original procedural Mirzapur radio stations:
 * - Folk music stations (synthesized harmonium/bansuri ragas, tanpura drone, dholak rhythms)
 * - Ambient talk stations (fictional Purvanchal hosts, bazaar bulletins, traffic & shayari interludes)
 * Zero external or copyrighted audio files.
 */

export type RadioStationId = 'off' | 'lok_fm' | 'ganga_talk' | 'katra_night' | 'highway_beats';

export type RadioKind = 'off' | 'music' | 'talk' | 'mixed';

export interface RadioTrack {
  id: string;
  title: string;
  artistOrHost: string;
  audioUrl?: string;
  kind: 'music' | 'talk';
  /** Duration in seconds before advancing to the next segment */
  durationSec: number;
  /** Fundamental drone frequency in Hz (e.g., C3=130.8, D3=146.8, E3=164.8) */
  rootHz: number;
  /** Scale ratios relative to rootHz for procedural folk melody */
  scaleRatios: number[];
  /** Beats per minute for dholak / percussion */
  bpm: number;
  /** Melody pattern as scale indices (-1 = rest) */
  melody: number[];
  /** Rhythmic taal steps (D = bass dholak ge, T = treble na/ta, B = both, . = rest) */
  taal: string;
  /** Waveform warmth for the lead folk instrument */
  instrument: 'bansuri' | 'harmonium' | 'ektara' | 'bed';
  /** Transcript lines shown in the radio ticker during talk/interlude tracks */
  talkLines?: string[];
}

export interface RadioStationDef {
  id: RadioStationId;
  frequency: string;
  name: string;
  shortName: string;
  tagline: string;
  accentColor: string;
  kind: RadioKind;
  tracks: RadioTrack[];
}

// Classic Indian folk scale ratios relative to Sa (root)
const RAGA_DESH = [1, 9 / 8, 4 / 3, 3 / 2, 15 / 8, 2, 9 / 4, 8 / 3];
const RAGA_BHAIRAVI = [1, 16 / 15, 6 / 5, 4 / 3, 3 / 2, 8 / 5, 9 / 5, 2];
const RAGA_PAHADI = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];
const FOLK_BIRHA = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 9 / 5, 2];

export const RADIO_STATIONS: RadioStationDef[] = [
  {
    id: 'off',
    frequency: '—',
    name: 'Radio Off',
    shortName: 'OFF',
    tagline: 'Ambient engine & town soundscape',
    accentColor: '#7f786c',
    kind: 'off',
    tracks: [],
  },
  {
    id: 'lok_fm',
    frequency: '91.4 FM',
    name: 'Mirzapur Lok FM',
    shortName: 'LOK FM',
    tagline: 'Classic Kajri, Birha & Ganga ghat folk',
    accentColor: '#d9a441',
    kind: 'music',
    tracks: [
      {id:'baraat',title:'Chowk Ki Baraat',artistOrHost:'Mirzapur Film Orchestra',audioUrl:'/radio/baraat.wav',kind:'music',durationSec:45,rootHz:132,scaleRatios:[1,1.25,1.5],bpm:112,melody:[0,1,2,1],taal:'D.T.',instrument:'harmonium'},
      {id:'ghat',title:'Ghat Ki Subah',artistOrHost:'Mirzapur Sessions',audioUrl:'/radio/ghat.wav',kind:'music',durationSec:36,rootHz:132,scaleRatios:[1,1.25,1.5],bpm:105,melody:[0,1,2,1],taal:'D.T.',instrument:'bansuri'},
      {
        id: 'lok_kajri',
        title: 'Sawan Kajri Dhun',
        artistOrHost: 'Vindhya Folk Ensemble',
        kind: 'music',
        durationSec: 46,
        rootHz: 146.83, // D3
        scaleRatios: RAGA_DESH,
        bpm: 96,
        melody: [0, 1, 2, 3, -1, 4, 3, 2, 3, 2, 1, 0, -1, 2, 1, 0],
        taal: 'D.TD.TB.',
        instrument: 'bansuri',
      },
      {
        id: 'lok_birha',
        title: 'Purvanchal Birha Beat',
        artistOrHost: 'Katra Mandali',
        kind: 'music',
        durationSec: 44,
        rootHz: 164.81, // E3
        scaleRatios: FOLK_BIRHA,
        bpm: 112,
        melody: [0, 2, 3, 4, 5, 4, 3, 2, 4, 4, 5, 3, 2, 1, 0, -1],
        taal: 'BT.TDT.T',
        instrument: 'harmonium',
      },
      {
        id: 'lok_chaiti',
        title: 'Chaiti Ghat Morning',
        artistOrHost: 'Ganga Baul Collective',
        kind: 'music',
        durationSec: 50,
        rootHz: 130.81, // C3
        scaleRatios: RAGA_PAHADI,
        bpm: 88,
        melody: [0, -1, 2, 3, 4, 3, 2, 0, 5, 4, 3, 2, 1, 2, 0, -1],
        taal: 'D..T.T',
        instrument: 'ektara',
      },
    ],
  },
  {
    id: 'ganga_talk',
    frequency: '98.2 FM',
    name: 'Ganga Baithak',
    shortName: 'BAITHAK',
    tagline: 'Chowk bulletins, rumors & local banter',
    accentColor: '#5ec2b7',
    kind: 'talk',
    tracks: [
      {
        id: 'talk_morning',
        title: 'Chai & Chowk Bulletin',
        artistOrHost: 'RJ Harihar',
        kind: 'talk',
        durationSec: 42,
        rootHz: 138.59,
        scaleRatios: RAGA_PAHADI,
        bpm: 72,
        melody: [0, -1, 2, -1, 3, -1, 2, -1],
        taal: 'D.......',
        instrument: 'bed',
        talkLines: [
          'Namaskar Mirzapur! Main hoon RJ Harihar — chai ka kulhad garam rakhiye.',
          'Main Chowk par aaj bheed tez hai; Verma Auto ke aage thoda aaram se nikaliye.',
          'Ganga kinaare hawa thandi chal rahi hai, sham ko ghat par bheed rehne ki ummeed hai.',
          'Sunne walon se darkhwast: horn zaroorat par hi bajaiye, mohalla abhi jaag raha hai.',
        ],
      },
      {
        id: 'talk_bazaar',
        title: 'Bazaar & Highway Report',
        artistOrHost: 'RJ Kamla',
        kind: 'talk',
        durationSec: 40,
        rootHz: 146.83,
        scaleRatios: RAGA_DESH,
        bpm: 76,
        melody: [0, -1, -1, 3, -1, 2, -1, 0],
        taal: 'D...T...',
        instrument: 'bed',
        talkLines: [
          'Purvanchal Highway par trucks ki katar aage badh rahi hai — left lane saaf rakhiye.',
          'Sharma Misthan par garma-garam jalebi utar chuki hai, bazaar wale keh rahe hain jaldi aao.',
          'Industrial Yard mein aaj loading ka kaam dhoom se chal raha hai — dust alert zyaada hai.',
          'Sunte rahiye 98.2 Ganga Baithak — apna sheher, apni aawaz.',
        ],
      },
      {
        id: 'talk_rumors',
        title: 'Purvanchal Baat-Cheet',
        artistOrHost: 'Pandit Ji & Caller',
        kind: 'talk',
        durationSec: 44,
        rootHz: 130.81,
        scaleRatios: RAGA_BHAIRAVI,
        bpm: 68,
        melody: [0, -1, 1, -1, 3, -1, 2, -1],
        taal: 'D.......',
        instrument: 'bed',
        talkLines: [
          'Caller: Pandit ji, haveli ke bahar itni kaali SUVs kyun khadi hain aaj?',
          'Host: Are bhai, Purvanchal hai — chai piyo, khabar khud chal ke chowk tak aa jaayegi.',
          'Thana crossing par patrolling badh gayi hai, kagazat aur helmet poora rakhna behtar hai.',
          'Agli ghadi mein wapas lautenge taza lok sangeet ke saath.',
        ],
      },
    ],
  },
  {
    id: 'katra_night',
    frequency: '104.8 FM',
    name: 'Katra Night Vibes',
    shortName: 'KATRA PM',
    tagline: 'Late-night Bhairavi, bansuri & shayari',
    accentColor: '#c084fc',
    kind: 'mixed',
    tracks: [
      {id:'saawan',title:'Saawan Ki Shaam',artistOrHost:'Mirzapur Film Orchestra',audioUrl:'/radio/saawan.wav',kind:'music',durationSec:45,rootHz:110,scaleRatios:[1,1.2,1.5],bpm:86,melody:[0,2,1,0],taal:'D.T.',instrument:'bansuri'},
      {id:'neon',title:'Katra After Dark',artistOrHost:'Mirzapur Sessions',audioUrl:'/radio/neon.wav',kind:'music',durationSec:36,rootHz:110,scaleRatios:[1,1.2,1.5],bpm:96,melody:[0,2,1,0],taal:'D.T.',instrument:'bed'},
      {
        id: 'night_bhairavi',
        title: 'Raag Bhairavi at Dusk',
        artistOrHost: 'Mirzapur Sarangi Club',
        kind: 'music',
        durationSec: 52,
        rootHz: 123.47, // B2
        scaleRatios: RAGA_BHAIRAVI,
        bpm: 74,
        melody: [0, 1, 2, 3, 4, 3, 2, 1, 0, -1, 2, 1, 3, 2, 1, 0],
        taal: 'D..T.D..',
        instrument: 'bansuri',
      },
      {
        id: 'night_shayari',
        title: 'Mehfil-e-Katra',
        artistOrHost: 'Ustad Fareed',
        kind: 'talk',
        durationSec: 40,
        rootHz: 130.81,
        scaleRatios: RAGA_BHAIRAVI,
        bpm: 64,
        melody: [0, -1, 2, 3, -1, 1, -1, 0],
        taal: 'D.......',
        instrument: 'bed',
        talkLines: [
          'Raat gehri hoti hai to Mirzapur ki sadkein sirf khamoshi aur hawa ki baatein sunti hain.',
          'Gali ke mod par jalta ek diya bhi poore mohalle ko raah dikha deta hai.',
          'Kisi ko jaldi ghar pahunchna hai, kisi ko abhi sheher se hisaab barabar karna hai.',
          'Halke suron ke saath chaliye — 104.8 Katra Night Vibes.',
        ],
      },
    ],
  },
  {
    id: 'highway_beats',
    frequency: '107.6 FM',
    name: 'Purvanchal Highway',
    shortName: 'HIGHWAY',
    tagline: 'Upbeat dhaba folk & road anthem rhythms',
    accentColor: '#e67e22',
    kind: 'mixed',
    tracks: [
      {
        id: 'hw_dhaba',
        title: 'Grand Trunk Dhaba Groove',
        artistOrHost: 'Dholak Express',
        kind: 'music',
        durationSec: 44,
        rootHz: 174.61, // F3
        scaleRatios: FOLK_BIRHA,
        bpm: 126,
        melody: [0, 0, 2, 4, 5, 4, 3, 2, 4, 5, 6, 5, 4, 2, 3, 0],
        taal: 'BTTDBTDT',
        instrument: 'harmonium',
      },
      {
        id: 'hw_call',
        title: 'Highway Dhaba Shoutout',
        artistOrHost: 'RJ Babban',
        kind: 'talk',
        durationSec: 36,
        rootHz: 164.81,
        scaleRatios: RAGA_PAHADI,
        bpm: 104,
        melody: [0, -1, 3, -1, 4, -1, 2, -1],
        taal: 'D..T..',
        instrument: 'bed',
        talkLines: [
          'O highway walon! Agle mod par kadak adrak chai aur dal tadka taiyaar hai!',
          'Thoda raftaar mein niyantran rakhiye — raat ko cattle crossing ka dhyan zaroori hai.',
          'Apna manpasand folk gana sunne ke liye dial ghumate rahiye — 107.6!',
        ],
      },
      {
        id: 'hw_river',
        title: 'Bridge Crossing Reel',
        artistOrHost: 'Eastern Brass Folk',
        kind: 'music',
        durationSec: 42,
        rootHz: 146.83,
        scaleRatios: RAGA_PAHADI,
        bpm: 120,
        melody: [0, 2, 4, 5, 4, 2, 3, 1, 2, 4, 5, 7, 5, 4, 2, 0],
        taal: 'BDTDBD.T',
        instrument: 'ektara',
      },
    ],
  },
];

export const RADIO_STATION_ORDER: RadioStationId[] = RADIO_STATIONS.map((s) => s.id);

export function getRadioStation(id: RadioStationId): RadioStationDef {
  return RADIO_STATIONS.find((s) => s.id === id) ?? RADIO_STATIONS[0];
}
