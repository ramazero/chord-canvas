import { describe, expect, it } from 'vitest';
import { GestureEngine, type Landmark, type TrackedHand } from './gestureEngine';

function hand(handedness: 'left' | 'right', distances: Partial<Record<8 | 12 | 16 | 20, number>> = {}): TrackedHand {
  const landmarks: Landmark[] = Array.from({ length: 21 }, () => ({ x: 1, y: 0, z: 0 }));
  landmarks[0] = { x: 0, y: 0, z: 0 };
  landmarks[9] = { x: 0, y: 1, z: 0 };
  landmarks[4] = { x: 0, y: 0, z: 0 };
  for (const tip of [8, 12, 16, 20] as const) {
    landmarks[tip] = { x: distances[tip] ?? 0.8, y: 0, z: 0 };
  }
  return { handedness, score: 0.99, landmarks };
}

describe('GestureEngine', () => {
  it('requires stable close frames and uses an open hysteresis threshold', () => {
    const engine = new GestureEngine({ closeRatio: 0.38, openRatio: 0.5, stableFrames: 2 });
    expect(engine.update([hand('left', { 8: 0.3 })], 0)).toEqual([]);
    expect(engine.update([hand('left', { 8: 0.3 })], 16)).toEqual([
      { type: 'start', hand: 'left', finger: 'index' },
    ]);
    expect(engine.update([hand('left', { 8: 0.44 })], 32)).toEqual([]);
    expect(engine.update([hand('left', { 8: 0.7 })], 48)).toEqual([]);
    expect(engine.update([hand('left', { 8: 0.7 })], 64)).toEqual([
      { type: 'release', hand: 'left', finger: 'index' },
    ]);
  });

  it('tracks physical left and right hands independently', () => {
    const engine = new GestureEngine({ stableFrames: 1 });
    expect(engine.update([hand('left', { 8: 0.2 }), hand('right', { 12: 0.2 })], 0)).toEqual([
      { type: 'start', hand: 'left', finger: 'index' },
      { type: 'start', hand: 'right', finger: 'middle' },
    ]);
  });

  it('changes fingers without releasing the hand voice', () => {
    const engine = new GestureEngine({ stableFrames: 1 });
    engine.update([hand('left', { 8: 0.2 })], 0);
    expect(engine.update([hand('left', { 12: 0.2 })], 16)).toEqual([
      { type: 'change', hand: 'left', finger: 'middle', previousFinger: 'index' },
    ]);
  });

  it('releases a missing hand after its grace period', () => {
    const engine = new GestureEngine({ stableFrames: 1, lostGraceMs: 100 });
    engine.update([hand('right', { 8: 0.2 })], 0);
    expect(engine.update([], 50)).toEqual([]);
    expect(engine.update([], 101)).toEqual([
      { type: 'release', hand: 'right', finger: 'index' },
    ]);
  });
});
