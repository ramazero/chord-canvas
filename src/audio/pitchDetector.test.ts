import { describe, expect, it } from 'vitest';
import { detectPitch } from './pitchDetector';

function sine(hz: number, sampleRate = 48_000, length = 4096): Float32Array {
  return Float32Array.from({ length }, (_, index) =>
    0.3 * Math.sin((2 * Math.PI * hz * index) / sampleRate),
  );
}

describe('detectPitch', () => {
  it('detects A4 within one percent', () => {
    const result = detectPitch(sine(440), 48_000);
    expect(result.voiced).toBe(true);
    expect(result.frequency).toBeCloseTo(440, 0);
    expect(result.confidence).toBeGreaterThan(0.8);
  });

  it('does not identify silence as a voice', () => {
    expect(detectPitch(new Float32Array(4096), 48_000)).toEqual({
      voiced: false,
      frequency: 0,
      confidence: 0,
      rms: 0,
    });
  });
});
