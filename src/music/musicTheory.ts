export const KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
export type KeyName = (typeof KEYS)[number];
export type Hand = 'left' | 'right';
export type Finger = 'index' | 'middle' | 'ring' | 'little';

export interface ChordDefinition {
  id: `${Hand}-${Finger}`;
  hand: Hand;
  finger: Finger;
  degree: 'I' | 'ii' | 'iii' | 'IV' | 'V' | 'vi' | 'vii°' | 'I↑';
  symbol: string;
  midi: [number, number, number];
  notes: [string, string, string];
}

const KEY_ROOT: Record<KeyName, number> = {
  C: 0,
  'C♯': 1,
  D: 2,
  'E♭': 3,
  E: 4,
  F: 5,
  'F♯': 6,
  G: 7,
  'A♭': 8,
  A: 9,
  'B♭': 10,
  B: 11,
};
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const TRIADS = [
  [0, 4, 7],
  [0, 3, 7],
  [0, 3, 7],
  [0, 4, 7],
  [0, 4, 7],
  [0, 3, 7],
  [0, 3, 6],
] as const;
const SLOTS: Array<[Hand, Finger, ChordDefinition['degree'], number]> = [
  ['left', 'index', 'I', 0],
  ['left', 'middle', 'ii', 1],
  ['left', 'ring', 'iii', 2],
  ['left', 'little', 'IV', 3],
  ['right', 'index', 'V', 4],
  ['right', 'middle', 'vi', 5],
  ['right', 'ring', 'vii°', 6],
  ['right', 'little', 'I↑', 7],
];

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function frequencyToMidi(frequency: number): number {
  return 69 + 12 * Math.log2(frequency / 440);
}

export function midiToNoteName(midi: number): string {
  return `${NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;
}

export function buildChordDeck(key: KeyName): ChordDefinition[] {
  const transpose = KEY_ROOT[key];
  return SLOTS.map(([hand, finger, degree, slot]) => {
    const scaleIndex = slot % 7;
    const root = 72 + transpose + MAJOR_SCALE[scaleIndex] + (slot === 7 ? 12 : 0);
    const midi = TRIADS[scaleIndex].map((interval) => root + interval) as [number, number, number];
    const rootName = NOTE_NAMES[root % 12];
    const suffix = scaleIndex === 6 ? 'dim' : [1, 2, 5].includes(scaleIndex) ? 'm' : '';

    return {
      id: `${hand}-${finger}`,
      hand,
      finger,
      degree,
      symbol: slot === 7 ? `${rootName}⁶` : `${rootName}${suffix}`,
      midi,
      notes: midi.map(midiToNoteName) as [string, string, string],
    };
  });
}

export function nearestScaleMidi(frequency: number, key: KeyName): number {
  const detected = frequencyToMidi(frequency);
  const root = KEY_ROOT[key];
  const center = Math.round(detected);
  const candidates = Array.from({ length: 25 }, (_, index) => center - 12 + index).filter((midi) =>
    MAJOR_SCALE.includes((((midi - root) % 12 + 12) % 12) as (typeof MAJOR_SCALE)[number]),
  );
  return candidates.reduce((best, midi) =>
    Math.abs(midi - detected) < Math.abs(best - detected) ? midi : best,
  );
}
