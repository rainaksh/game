import {TypingFingerId} from '../types.ts';

export interface TypingLesson {
  id: string;
  number: number;
  stage: 'home_row' | 'top_row' | 'bottom_row' | 'numbers_symbols' | 'stories_speed' | 'games';
  stageLabel: string;
  title: string;
  focusKeys: string[];
  targetWpm: number;
  targetAccuracy: number;
  prompt: string;
  tip: string;
}

export const FINGER_META: Record<
  TypingFingerId,
  {
    label: string;
    shortLabel: string;
    hand: 'Left' | 'Right' | 'Thumbs';
    colorHex: string;
    homeKey: string;
  }
> = {
  L_PINKY: {
    label: 'Left Pinky Finger',
    shortLabel: 'L Pinky',
    hand: 'Left',
    colorHex: '#EF4444',
    homeKey: 'A',
  },
  L_RING: {
    label: 'Left Ring Finger',
    shortLabel: 'L Ring',
    hand: 'Left',
    colorHex: '#F97316',
    homeKey: 'S',
  },
  L_MIDDLE: {
    label: 'Left Middle Finger',
    shortLabel: 'L Middle',
    hand: 'Left',
    colorHex: '#EAB308',
    homeKey: 'D',
  },
  L_INDEX: {
    label: 'Left Index Finger',
    shortLabel: 'L Index',
    hand: 'Left',
    colorHex: '#10B981',
    homeKey: 'F',
  },
  THUMB: {
    label: 'Either Thumb (Spacebar)',
    shortLabel: 'Thumb',
    hand: 'Thumbs',
    colorHex: '#0284C7',
    homeKey: 'SPACE',
  },
  R_INDEX: {
    label: 'Right Index Finger',
    shortLabel: 'R Index',
    hand: 'Right',
    colorHex: '#06B6D4',
    homeKey: 'J',
  },
  R_MIDDLE: {
    label: 'Right Middle Finger',
    shortLabel: 'R Middle',
    hand: 'Right',
    colorHex: '#3B82F6',
    homeKey: 'K',
  },
  R_RING: {
    label: 'Right Ring Finger',
    shortLabel: 'R Ring',
    hand: 'Right',
    colorHex: '#8B5CF6',
  homeKey: 'L',
  },
  R_PINKY: {
    label: 'Right Pinky Finger',
    shortLabel: 'R Pinky',
    hand: 'Right',
    colorHex: '#EC4899',
    homeKey: ';',
  },
};

export interface VirtualKeyDef {
  code: string;
  label: string;
  shiftLabel?: string;
  finger: TypingFingerId;
  widthUnits?: number;
}

export const KEYBOARD_ROWS: VirtualKeyDef[][] = [
  [
    {code: '`', label: '`', shiftLabel: '~', finger: 'L_PINKY'},
    {code: '1', label: '1', shiftLabel: '!', finger: 'L_PINKY'},
    {code: '2', label: '2', shiftLabel: '@', finger: 'L_RING'},
    {code: '3', label: '3', shiftLabel: '#', finger: 'L_MIDDLE'},
    {code: '4', label: '4', shiftLabel: '$', finger: 'L_INDEX'},
    {code: '5', label: '5', shiftLabel: '%', finger: 'L_INDEX'},
    {code: '6', label: '6', shiftLabel: '^', finger: 'R_INDEX'},
    {code: '7', label: '7', shiftLabel: '&', finger: 'R_INDEX'},
    {code: '8', label: '8', shiftLabel: '*', finger: 'R_MIDDLE'},
    {code: '9', label: '9', shiftLabel: '(', finger: 'R_RING'},
    {code: '0', label: '0', shiftLabel: ')', finger: 'R_PINKY'},
    {code: '-', label: '-', shiftLabel: '_', finger: 'R_PINKY'},
    {code: '=', label: '=', shiftLabel: '+', finger: 'R_PINKY'},
    {code: 'BACKSPACE', label: 'Back', finger: 'R_PINKY', widthUnits: 1.8},
  ],
  [
    {code: 'TAB', label: 'Tab', finger: 'L_PINKY', widthUnits: 1.5},
    {code: 'q', label: 'Q', finger: 'L_PINKY'},
    {code: 'w', label: 'W', finger: 'L_RING'},
    {code: 'e', label: 'E', finger: 'L_MIDDLE'},
    {code: 'r', label: 'R', finger: 'L_INDEX'},
    {code: 't', label: 'T', finger: 'L_INDEX'},
    {code: 'y', label: 'Y', finger: 'R_INDEX'},
    {code: 'u', label: 'U', finger: 'R_INDEX'},
    {code: 'i', label: 'I', finger: 'R_MIDDLE'},
    {code: 'o', label: 'O', finger: 'R_RING'},
    {code: 'p', label: 'P', finger: 'R_PINKY'},
    {code: '[', label: '[', shiftLabel: '{', finger: 'R_PINKY'},
    {code: ']', label: ']', shiftLabel: '}', finger: 'R_PINKY'},
    {code: '\\', label: '\\', shiftLabel: '|', finger: 'R_PINKY', widthUnits: 1.3},
  ],
  [
    {code: 'CAPS', label: 'Caps', finger: 'L_PINKY', widthUnits: 1.8},
    {code: 'a', label: 'A', finger: 'L_PINKY'},
    {code: 's', label: 'S', finger: 'L_RING'},
    {code: 'd', label: 'D', finger: 'L_MIDDLE'},
    {code: 'f', label: 'F', finger: 'L_INDEX'},
    {code: 'g', label: 'G', finger: 'L_INDEX'},
    {code: 'h', label: 'H', finger: 'R_INDEX'},
    {code: 'j', label: 'J', finger: 'R_INDEX'},
    {code: 'k', label: 'K', finger: 'R_MIDDLE'},
    {code: 'l', label: 'L', finger: 'R_RING'},
    {code: ';', label: ';', shiftLabel: ':', finger: 'R_PINKY'},
    {code: "'", label: "'", shiftLabel: '"', finger: 'R_PINKY'},
    {code: 'ENTER', label: 'Enter', finger: 'R_PINKY', widthUnits: 2.0},
  ],
  [
    {code: 'SHIFT_L', label: 'Shift', finger: 'L_PINKY', widthUnits: 2.3},
    {code: 'z', label: 'Z', finger: 'L_PINKY'},
    {code: 'x', label: 'X', finger: 'L_RING'},
    {code: 'c', label: 'C', finger: 'L_MIDDLE'},
    {code: 'v', label: 'V', finger: 'L_INDEX'},
    {code: 'b', label: 'B', finger: 'L_INDEX'},
    {code: 'n', label: 'N', finger: 'R_INDEX'},
    {code: 'm', label: 'M', finger: 'R_INDEX'},
    {code: ',', label: ',', shiftLabel: '<', finger: 'R_MIDDLE'},
    {code: '.', label: '.', shiftLabel: '>', finger: 'R_RING'},
    {code: '/', label: '/', shiftLabel: '?', finger: 'R_PINKY'},
    {code: 'SHIFT_R', label: 'Shift', finger: 'R_PINKY', widthUnits: 2.5},
  ],
  [
    {code: ' ', label: 'Spacebar', finger: 'THUMB', widthUnits: 7.5},
  ],
];

export function resolveCharKeyInfo(char: string): {
  baseCode: string;
  needsShift: boolean;
  finger: TypingFingerId;
} {
  if (!char || char === ' ') {
    return {baseCode: ' ', needsShift: false, finger: 'THUMB'};
  }
  const lower = char.toLowerCase();
  for (const row of KEYBOARD_ROWS) {
    for (const k of row) {
      if (k.code === lower) {
        const isUpperAlpha = char >= 'A' && char <= 'Z';
        return {baseCode: k.code, needsShift: isUpperAlpha, finger: k.finger};
      }
      if (k.shiftLabel === char) {
        return {baseCode: k.code, needsShift: true, finger: k.finger};
      }
    }
  }
  return {baseCode: ' ', needsShift: false, finger: 'THUMB'};
}

export const TYPING_STAGES: Array<{
  id: TypingLesson['stage'];
  label: string;
  subtitle: string;
}> = [
  {id: 'home_row', label: 'Stage 1: Home Row', subtitle: 'Anchor index fingers on F and J'},
  {id: 'top_row', label: 'Stage 2: Top Row', subtitle: 'Reach cleanly upward and return home'},
  {id: 'bottom_row', label: 'Stage 3: Bottom Row & Shift', subtitle: 'Capitals, commas, periods, and lower keys'},
  {id: 'numbers_symbols', label: 'Stage 4: Numbers & Code', subtitle: 'Digits, punctuation, and symbol mastery'},
  {id: 'stories_speed', label: 'Stage 5: Fluency Sprints', subtitle: 'Real sentences and pro speed passages'},
];

export const TYPING_LESSONS: TypingLesson[] = [
  {
    id: 'tc_01_fj',
    number: 1,
    stage: 'home_row',
    stageLabel: 'Stage 1 · Home Row',
    title: 'Keys F & J Anchor',
    focusKeys: ['F', 'J', 'Space'],
    targetWpm: 18,
    targetAccuracy: 94,
    prompt: 'fff jjj fff jjj fjf jfj ff jj fj jf fff jjj fjf',
    tip: 'Feel the small raised bumps on F and J with your left and right index fingers.',
  },
  {
    id: 'tc_02_dk',
    number: 2,
    stage: 'home_row',
    stageLabel: 'Stage 1 · Home Row',
    title: 'Keys D & K',
    focusKeys: ['D', 'K', 'F', 'J'],
    targetWpm: 20,
    targetAccuracy: 94,
    prompt: 'ddd kkk dkd kdk dfd jkj fjdk dfjk kdfj ddd kkk',
    tip: 'Use your middle fingers for D and K while keeping index fingers light on F and J.',
  },
  {
    id: 'tc_03_sl',
    number: 3,
    stage: 'home_row',
    stageLabel: 'Stage 1 · Home Row',
    title: 'Keys S & L',
    focusKeys: ['S', 'L', 'D', 'K'],
    targetWpm: 22,
    targetAccuracy: 94,
    prompt: 'sss lll sls lsl sld lsk sad lad fallask dad flask',
    tip: 'Ring fingers press S and L cleanly without lifting your whole palm.',
  },
  {
    id: 'tc_04_a_semi',
    number: 4,
    stage: 'home_row',
    stageLabel: 'Stage 1 · Home Row',
    title: 'Keys A & ; Plus Words',
    focusKeys: ['A', ';', 'S', 'L', 'D', 'F'],
    targetWpm: 24,
    targetAccuracy: 95,
    prompt: 'aaa ;;; asa ;l; ask; all; fall; glad; salad; dash; half;',
    tip: 'Pinky fingers handle A and semicolon with steady rhythm.',
  },
  {
    id: 'tc_05_gh_home',
    number: 5,
    stage: 'home_row',
    stageLabel: 'Stage 1 · Home Row',
    title: 'G & H Index Reach',
    focusKeys: ['G', 'H', 'A', 'S', 'D', 'F'],
    targetWpm: 26,
    targetAccuracy: 95,
    prompt: 'fgf jhj glad hall half sash glass flash jag dash flag shall',
    tip: 'Slide index fingers sideways from F to G and from J to H, then return.',
  },
  {
    id: 'tc_06_ei',
    number: 6,
    stage: 'top_row',
    stageLabel: 'Stage 2 · Top Row',
    title: 'Top Reach E & I',
    focusKeys: ['E', 'I', 'D', 'K'],
    targetWpm: 28,
    targetAccuracy: 95,
    prompt: 'ded kik like side life slide hide lied field ideal inside',
    tip: 'Middle fingers reach straight up from D to E and from K to I.',
  },
  {
    id: 'tc_07_ru_ty',
    number: 7,
    stage: 'top_row',
    stageLabel: 'Stage 2 · Top Row',
    title: 'R, U, T & Y Fluency',
    focusKeys: ['R', 'U', 'T', 'Y'],
    targetWpm: 30,
    targetAccuracy: 95,
    prompt: 'true jury duty rust try your style steady trust flight',
    tip: 'Keep wrists neutral and float fingers lightly back to F and J after reaching.',
  },
  {
    id: 'tc_08_wopq',
    number: 8,
    stage: 'top_row',
    stageLabel: 'Stage 2 · Top Row',
    title: 'Complete Top Row (Q, W, O, P)',
    focusKeys: ['Q', 'W', 'O', 'P'],
    targetWpm: 32,
    targetAccuracy: 95,
    prompt: 'quick power word play top quote work flow pilot quality',
    tip: 'Ring fingers handle W and O; pinkies reach straight up for Q and P.',
  },
  {
    id: 'tc_09_bottom_cvmn',
    number: 9,
    stage: 'bottom_row',
    stageLabel: 'Stage 3 · Bottom Row',
    title: 'C, V, M, N & B Keys',
    focusKeys: ['C', 'V', 'B', 'N', 'M'],
    targetWpm: 34,
    targetAccuracy: 95,
    prompt: 'calm mind clear vision brave team climb mountain victory',
    tip: 'Curl fingers slightly downward rather than twisting your wrists.',
  },
  {
    id: 'tc_10_shift_punct',
    number: 10,
    stage: 'bottom_row',
    stageLabel: 'Stage 3 · Bottom Row',
    title: 'Shift Capitals & Punctuation',
    focusKeys: ['Shift', 'Z', 'X', ',', '.', '?'],
    targetWpm: 35,
    targetAccuracy: 96,
    prompt: 'Stay calm, focus daily, and master every key. Ready? Yes!',
    tip: 'Use the opposite hand Shift key when capitalizing letters.',
  },
  {
    id: 'tc_11_numbers',
    number: 11,
    stage: 'numbers_symbols',
    stageLabel: 'Stage 4 · Numbers & Code',
    title: 'Number Row Precision',
    focusKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    targetWpm: 32,
    targetAccuracy: 95,
    prompt: 'Room 104 opens at 09:30 with 25 players and 875 bonus coins.',
    tip: 'Reach deliberately to the top digit row and snap back to home row.',
  },
  {
    id: 'tc_12_code_symbols',
    number: 12,
    stage: 'numbers_symbols',
    stageLabel: 'Stage 4 · Numbers & Code',
    title: 'Developer Brackets & Symbols',
    focusKeys: ['{', '}', '(', ')', '=', '+', ';'],
    targetWpm: 30,
    targetAccuracy: 94,
    prompt: 'const score = (wpm * accuracy) / 100; if (score >= 45) levelUp();',
    tip: 'Keep right pinky steady for brackets, quotes, equals, and semicolons.',
  },
  {
    id: 'tc_13_sprint_classic',
    number: 13,
    stage: 'stories_speed',
    stageLabel: 'Stage 5 · Fluency Sprints',
    title: 'Touch Typing Rhythm Story',
    focusKeys: ['All Keys'],
    targetWpm: 42,
    targetAccuracy: 96,
    prompt:
      'Consistent daily practice builds muscle memory faster than rushing. Look at the screen, keep relaxed shoulders, and let accuracy guide your speed.',
    tip: 'Do not look down at the keys; trust your home-row anchor fingers.',
  },
  {
    id: 'tc_14_pro_arena',
    number: 14,
    stage: 'stories_speed',
    stageLabel: 'Stage 5 · Fluency Sprints',
    title: 'Grandmaster Speed Trial',
    focusKeys: ['All Keys', 'Numbers', 'Punctuation'],
    targetWpm: 55,
    targetAccuracy: 97,
    prompt:
      'Champions in 2026 combine swift reflexes with quiet precision. Every keystroke counts when racing live across multiplayer voice rooms and typing sprints!',
    tip: 'Look one word ahead while typing so your fingers flow smoothly.',
  },
];

export const PLACEMENT_TEST_PROMPT =
  'Touch typing saves hours every week by letting thoughts flow directly onto the screen. Keep your fingers anchored on home row and type at a steady, comfortable pace.';

export const STARRY_GAME_WORDS = [
  'home',
  'star',
  'swift',
  'moon',
  'flash',
  'focus',
  'cloud',
  'key',
  'touch',
  'rhythm',
  'quest',
  'crown',
  'typing',
  'skill',
  'sprint',
  'silver',
  'bright',
  'arcade',
  'dream',
  'flight',
  'steady',
  'victory',
  'legend',
  'shield',
  'spark',
  'orbit',
];
