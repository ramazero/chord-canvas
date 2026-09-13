import type { Hand, KeyName } from '../music/musicTheory';
import { ChordSynth } from './chordSynth';
import { PitchCorrection, type CorrectionFrame } from './pitchCorrection';
import { detectPitch } from './pitchDetector';

export type AudioEngineState = 'idle' | 'starting' | 'active' | 'stopping';

export interface AudioSettings {
  monitoring: boolean;
  correctionStrength: number;
  mix: number;
  chordVolume: number;
}

export interface AudioEngineDeps {
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createContext?: () => AudioContext;
  requestFrame?: typeof requestAnimationFrame;
  cancelFrame?: typeof cancelAnimationFrame;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export class AudioEngine {
  state: AudioEngineState = 'idle';
  settings: AudioSettings = { monitoring: false, correctionStrength: 0.45, mix: 0.7, chordVolume: 0.65 };
  key: KeyName = 'C';
  onPitchFrame: ((frame: CorrectionFrame | null) => void) | null = null;

  private readonly deps: Required<Pick<AudioEngineDeps, 'requestFrame' | 'cancelFrame'>> & AudioEngineDeps;
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private shifter: AudioWorkletNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private chordSynth: ChordSynth | null = null;
  private animationFrame: number | null = null;
  private pitchCorrection = new PitchCorrection();
  private lastPitchEmit = 0;

  constructor(deps: AudioEngineDeps = {}) {
    this.deps = {
      ...deps,
      requestFrame: deps.requestFrame ?? globalThis.requestAnimationFrame?.bind(globalThis) ?? ((callback) => globalThis.setTimeout(() => callback(performance.now()), 16)),
      cancelFrame: deps.cancelFrame ?? globalThis.cancelAnimationFrame?.bind(globalThis) ?? globalThis.clearTimeout,
    };
  }

  async start(): Promise<void> {
    if (this.state === 'active' || this.state === 'starting') return;
    this.state = 'starting';
    const Context = globalThis.AudioContext;
    const context = this.deps.createContext?.() ?? (Context ? new Context({ latencyHint: 'interactive' }) : null);
    if (!context) {
      this.state = 'idle';
      throw new Error('Web Audio is unavailable in this browser.');
    }
    this.context = context;

    try {
      await context.resume?.();
      const getUserMedia = this.deps.getUserMedia ?? navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices);
      if (!getUserMedia) throw new Error('Microphone access is unavailable in this browser.');
      this.stream = await getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      if (typeof context.createGain === 'function') await this.createGraph(context, this.stream);
      this.state = 'active';
    } catch (error) {
      this.stream?.getTracks().forEach((track) => track.stop());
      this.stream = null;
      await context.close?.();
      this.context = null;
      this.state = 'idle';
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (this.state === 'idle') return;
    this.state = 'stopping';
    if (this.animationFrame !== null) this.deps.cancelFrame(this.animationFrame);
    this.animationFrame = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.chordSynth?.disconnect();
    this.chordSynth = null;
    for (const node of [this.analyser, this.shifter, this.dryGain, this.wetGain, this.monitorGain]) {
      try { node?.disconnect(); } catch { /* already disconnected */ }
    }
    this.analyser = null;
    this.shifter = null;
    this.dryGain = null;
    this.wetGain = null;
    this.monitorGain = null;
    this.pitchCorrection.reset();
    this.onPitchFrame?.(null);
    try { await this.context?.close?.(); } finally {
      this.context = null;
      this.state = 'idle';
    }
  }

  attackChord(hand: Hand, midi: [number, number, number]): void {
    this.chordSynth?.attack(hand, midi);
  }

  releaseChord(hand: Hand): void {
    this.chordSynth?.release(hand);
  }

  setKey(key: KeyName): void {
    this.key = key;
    this.pitchCorrection.reset();
  }

  setMonitoring(enabled: boolean): void {
    this.settings = { ...this.settings, monitoring: enabled };
    if (this.monitorGain && this.context) {
      this.monitorGain.gain.setTargetAtTime(enabled ? 0.8 : 0, this.context.currentTime, 0.03);
    }
  }

  setCorrection(correctionStrength: number, mix: number): void {
    this.settings = { ...this.settings, correctionStrength: clamp(correctionStrength), mix: clamp(mix) };
    if (this.context && this.dryGain && this.wetGain) {
      this.dryGain.gain.setTargetAtTime(1 - this.settings.mix, this.context.currentTime, 0.03);
      this.wetGain.gain.setTargetAtTime(this.settings.mix, this.context.currentTime, 0.03);
    }
  }

  setChordVolume(value: number): void {
    const chordVolume = clamp(value);
    this.settings = { ...this.settings, chordVolume };
    this.chordSynth?.setVolume(chordVolume);
  }

  private async createGraph(context: AudioContext, stream: MediaStream): Promise<void> {
    const source = context.createMediaStreamSource(stream);
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.14;
    limiter.connect(context.destination);

    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 4096;
    this.dryGain = context.createGain();
    this.wetGain = context.createGain();
    this.monitorGain = context.createGain();
    this.dryGain.gain.value = 1 - this.settings.mix;
    this.wetGain.gain.value = this.settings.mix;
    this.monitorGain.gain.value = 0;
    source.connect(this.analyser);
    source.connect(this.dryGain);
    this.dryGain.connect(this.monitorGain);

    if (context.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      await context.audioWorklet.addModule(new URL('./pitch-shifter.worklet.js', import.meta.url));
      this.shifter = new AudioWorkletNode(context, 'natural-pitch-shifter');
      source.connect(this.shifter);
      this.shifter.connect(this.wetGain);
    } else {
      source.connect(this.wetGain);
    }
    this.wetGain.connect(this.monitorGain);
    this.monitorGain.connect(limiter);
    this.chordSynth = new ChordSynth(context, limiter);
    this.chordSynth.setVolume(this.settings.chordVolume);
    this.analyze();
  }

  private analyze = (): void => {
    if (!this.analyser || !this.context || this.state === 'stopping') return;
    const samples = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(samples);
    const nowMs = performance.now();
    const reading = detectPitch(samples, this.context.sampleRate);
    const frame = this.pitchCorrection.update(reading, this.key, this.settings.correctionStrength, nowMs);
    const ratioParam = this.shifter?.parameters.get('ratio');
    ratioParam?.setTargetAtTime(frame.ratio, this.context.currentTime, 0.09);
    if (nowMs - this.lastPitchEmit >= 33) {
      this.onPitchFrame?.(frame.voiced ? frame : null);
      this.lastPitchEmit = nowMs;
    }
    this.animationFrame = this.deps.requestFrame(this.analyze);
  };
}
