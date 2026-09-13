import type { KeyName } from '../music/musicTheory';
import {
  frequencyToMidi,
  midiToFrequency,
  midiToNoteName,
  nearestScaleMidi,
} from '../music/musicTheory';
import type { PitchReading } from './pitchDetector';

export interface CorrectionFrame {
  voiced: boolean;
  detectedNote: string;
  targetNote: string;
  frequency: number;
  targetFrequency: number;
  cents: number;
  ratio: number;
}

const EMPTY_FRAME: CorrectionFrame = {
  voiced: false,
  detectedNote: '—',
  targetNote: '—',
  frequency: 0,
  targetFrequency: 0,
  cents: 0,
  ratio: 1,
};

export class PitchCorrection {
  private ratio = 1;
  private lastUpdateMs: number | null = null;
  private lastVoicedMs: number | null = null;

  update(reading: PitchReading, key: KeyName, strength: number, nowMs: number): CorrectionFrame {
    if (!reading.voiced || reading.confidence < 0.72 || reading.rms < 0.01) {
      if (this.lastVoicedMs === null || nowMs - this.lastVoicedMs >= 150) this.ratio = 1;
      this.lastUpdateMs = nowMs;
      return { ...EMPTY_FRAME, ratio: this.ratio };
    }

    const detectedMidi = frequencyToMidi(reading.frequency);
    const nearestMidi = nearestScaleMidi(reading.frequency, key);
    const semitones = Math.max(-6, Math.min(6, nearestMidi - detectedMidi));
    const correctionAmount = Math.max(0, Math.min(1, strength));
    const targetRatio = 2 ** ((semitones * correctionAmount) / 12);
    const deltaMs = this.lastUpdateMs === null ? 16 : Math.max(0, nowMs - this.lastUpdateMs);
    const alpha = 1 - Math.exp(-deltaMs / 90);
    this.ratio += (targetRatio - this.ratio) * alpha;
    this.lastUpdateMs = nowMs;
    this.lastVoicedMs = nowMs;

    return {
      voiced: true,
      detectedNote: midiToNoteName(detectedMidi),
      targetNote: midiToNoteName(nearestMidi),
      frequency: reading.frequency,
      targetFrequency: midiToFrequency(nearestMidi),
      cents: semitones * 100,
      ratio: this.ratio,
    };
  }

  reset(): void {
    this.ratio = 1;
    this.lastUpdateMs = null;
    this.lastVoicedMs = null;
  }
}
