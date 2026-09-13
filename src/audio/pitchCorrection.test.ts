import { describe, expect, it } from 'vitest';
import { PitchCorrection } from './pitchCorrection';

describe('PitchCorrection', () => {
  it('moves partway toward the nearest selected-key note', () => {
    const result = new PitchCorrection().update(
      { voiced: true, frequency: 450, confidence: 0.95, rms: 0.2 },
      'C',
      0.5,
      100,
    );
    expect(result.detectedNote).toBe('A4');
    expect(result.targetNote).toBe('A4');
    expect(result.ratio).toBeLessThan(1);
    expect(result.ratio).toBeGreaterThan(440 / 450);
  });

  it('returns unity for unvoiced input', () => {
    expect(new PitchCorrection().update(
      { voiced: false, frequency: 0, confidence: 0, rms: 0 },
      'C',
      1,
      0,
    )).toMatchObject({ voiced: false, ratio: 1 });
  });

  it('limits correction to six semitones', () => {
    const result = new PitchCorrection().update(
      { voiced: true, frequency: 100, confidence: 1, rms: 0.3 },
      'C',
      1,
      0,
    );
    expect(Math.abs(result.cents)).toBeLessThanOrEqual(600);
  });
});
