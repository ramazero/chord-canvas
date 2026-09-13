import { describe, expect, it } from 'vitest';
import {
  buildChordDeck,
  midiToFrequency,
  midiToNoteName,
  nearestScaleMidi,
} from './musicTheory';

describe('buildChordDeck', () => {
  it('maps two hands to a fifth-octave C major chord deck', () => {
    expect(buildChordDeck('C').map((chord) => [chord.hand, chord.finger, chord.symbol, chord.midi])).toEqual([
      ['left', 'index', 'C', [72, 76, 79]],
      ['left', 'middle', 'Dm', [74, 77, 81]],
      ['left', 'ring', 'Em', [76, 79, 83]],
      ['left', 'little', 'F', [77, 81, 84]],
      ['right', 'index', 'G', [79, 83, 86]],
      ['right', 'middle', 'Am', [81, 84, 88]],
      ['right', 'ring', 'Bdim', [83, 86, 89]],
      ['right', 'little', 'C⁶', [84, 88, 91]],
    ]);
  });

  it('transposes the deck into D major', () => {
    expect(buildChordDeck('D').map((chord) => chord.midi[0])).toEqual([74, 76, 78, 79, 81, 83, 85, 86]);
  });
});

describe('pitch utilities', () => {
  it('converts A5 MIDI to its label and frequency', () => {
    expect(midiToNoteName(81)).toBe('A5');
    expect(midiToFrequency(81)).toBeCloseTo(880, 5);
  });

  it('chooses the nearest C major scale note', () => {
    expect(nearestScaleMidi(450, 'C')).toBe(69);
    expect(nearestScaleMidi(1035, 'C')).toBe(84);
  });
});
