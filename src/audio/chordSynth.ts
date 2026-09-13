import type { Hand } from '../music/musicTheory';
import { midiToFrequency } from '../music/musicTheory';

export interface VoiceController {
  release(): void;
}

export type VoiceFactory = (midi: [number, number, number]) => VoiceController;

export class ChordSynth {
  private readonly voices: Record<Hand, VoiceController | null> = { left: null, right: null };
  private readonly volumeNode: GainNode | null;
  private readonly createVoice: VoiceFactory;

  constructor(
    private readonly context: AudioContext,
    destination: AudioNode,
    voiceFactory?: VoiceFactory,
  ) {
    this.volumeNode = typeof context.createGain === 'function' ? context.createGain() : null;
    if (this.volumeNode) {
      this.volumeNode.gain.value = 0.65;
      this.volumeNode.connect(destination);
    }
    this.createVoice = voiceFactory ?? ((midi) => this.buildVoice(midi, this.volumeNode ?? destination));
  }

  attack(hand: Hand, midi: [number, number, number]): void {
    this.release(hand);
    this.voices[hand] = this.createVoice(midi);
  }

  release(hand: Hand): void {
    this.voices[hand]?.release();
    this.voices[hand] = null;
  }

  releaseAll(): void {
    this.release('left');
    this.release('right');
  }

  setVolume(value: number): void {
    if (!this.volumeNode) return;
    const volume = Math.max(0, Math.min(1, value));
    this.volumeNode.gain.setTargetAtTime(volume, this.context.currentTime, 0.02);
  }

  disconnect(): void {
    this.releaseAll();
    this.volumeNode?.disconnect();
  }

  private buildVoice(midi: [number, number, number], destination: AudioNode): VoiceController {
    const filter = this.context.createBiquadFilter();
    const envelope = this.context.createGain();
    const oscillators: OscillatorNode[] = [];
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    filter.Q.value = 0.7;
    envelope.gain.setValueAtTime(0.0001, this.context.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.16, this.context.currentTime + 0.035);
    filter.connect(envelope);
    envelope.connect(destination);

    for (const note of midi) {
      for (const layer of [
        { type: 'triangle' as OscillatorType, detune: 0, gain: 0.8 },
        { type: 'sine' as OscillatorType, detune: -7, gain: 0.2 },
      ]) {
        const oscillator = this.context.createOscillator();
        const layerGain = this.context.createGain();
        oscillator.type = layer.type;
        oscillator.frequency.value = midiToFrequency(note);
        oscillator.detune.value = layer.detune;
        layerGain.gain.value = layer.gain / midi.length;
        oscillator.connect(layerGain);
        layerGain.connect(filter);
        oscillator.start();
        oscillators.push(oscillator);
      }
    }

    let released = false;
    return {
      release: () => {
        if (released) return;
        released = true;
        const now = this.context.currentTime;
        envelope.gain.cancelScheduledValues(now);
        envelope.gain.setValueAtTime(Math.max(0.0001, envelope.gain.value), now);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        for (const oscillator of oscillators) oscillator.stop(now + 0.22);
        globalThis.setTimeout(() => {
          filter.disconnect();
          envelope.disconnect();
        }, 260);
      },
    };
  }
}
