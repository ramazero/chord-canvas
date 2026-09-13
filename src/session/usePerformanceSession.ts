import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioEngine } from '../audio/audioEngine';
import type { CorrectionFrame } from '../audio/pitchCorrection';
import { GestureEngine, type GestureEvent, type TrackedHand } from '../gestures/gestureEngine';
import { buildChordDeck, type Hand, type KeyName } from '../music/musicTheory';
import { HandTracker, type VisionFrame } from '../vision/handTracking';

export type SessionStatus = 'idle' | 'starting' | 'active' | 'stopping';
export interface CapabilityState {
  camera: 'idle' | 'active' | 'error';
  microphone: 'idle' | 'active' | 'error';
}
export interface SessionError {
  capability: 'camera' | 'microphone' | 'browser';
  message: string;
  recoverable: boolean;
}
export type ActiveChords = Record<Hand, `${Hand}-${string}` | null>;

interface TrackerLike {
  start(video: HTMLVideoElement, onFrame: (frame: VisionFrame) => void): Promise<void>;
  stop(): void;
}

interface GestureLike {
  update(hands: TrackedHand[], nowMs: number): GestureEvent[];
  reset(): GestureEvent[];
}

interface AudioLike {
  start(): Promise<void>;
  stop(): Promise<void>;
  attackChord(hand: Hand, midi: [number, number, number]): void;
  releaseChord(hand: Hand): void;
  setKey(key: KeyName): void;
  setChordVolume(value: number): void;
  setCorrection(strength: number, mix: number): void;
  setMonitoring(enabled: boolean): void;
  onPitchFrame: ((frame: CorrectionFrame | null) => void) | null;
}

export interface PerformanceDependencies {
  tracker: TrackerLike;
  gesture: GestureLike;
  audio: AudioLike;
}

const IDLE_CAPABILITIES: CapabilityState = { camera: 'idle', microphone: 'idle' };
const EMPTY_ACTIVE: ActiveChords = { left: null, right: null };

function capabilityError(capability: 'camera' | 'microphone', reason: unknown): SessionError {
  const denied = reason instanceof DOMException && reason.name === 'NotAllowedError';
  return {
    capability,
    message: denied
      ? `${capability === 'camera' ? 'Camera' : 'Microphone'} permission was denied. You can enable it in browser site settings and retry.`
      : `${capability === 'camera' ? 'Camera' : 'Microphone'} could not start. Check that a device is connected and not in use.`,
    recoverable: true,
  };
}

export function usePerformanceSession(provided?: PerformanceDependencies) {
  const dependencies = useRef<PerformanceDependencies | null>(null);
  if (!dependencies.current) {
    dependencies.current = provided ?? {
      tracker: new HandTracker(),
      gesture: new GestureEngine(),
      audio: new AudioEngine(),
    };
  }
  const { tracker, gesture, audio } = dependencies.current;

  const [status, setStatus] = useState<SessionStatus>('idle');
  const [capabilities, setCapabilities] = useState<CapabilityState>(IDLE_CAPABILITIES);
  const [error, setError] = useState<SessionError | null>(null);
  const [hands, setHands] = useState<TrackedHand[]>([]);
  const [activeByHand, setActiveByHand] = useState<ActiveChords>(EMPTY_ACTIVE);
  const [pitch, setPitch] = useState<CorrectionFrame | null>(null);
  const [keyName, setKeyState] = useState<KeyName>('C');
  const [chordVolume, setChordVolumeState] = useState(0.65);
  const [correctionStrength, setCorrectionStrengthState] = useState(0.45);
  const [mix, setMixState] = useState(0.7);
  const [monitoring, setMonitoringState] = useState(false);
  const headphonesConfirmed = useRef(false);
  const deckRef = useRef(buildChordDeck('C'));
  const startedRef = useRef(false);

  const routeGestures = useCallback((events: GestureEvent[]) => {
    for (const event of events) {
      if (event.type === 'release') {
        audio.releaseChord(event.hand);
        setActiveByHand((current) => ({ ...current, [event.hand]: null }));
        continue;
      }
      const chord = deckRef.current.find(({ hand, finger }) => hand === event.hand && finger === event.finger);
      if (!chord) continue;
      audio.attackChord(event.hand, chord.midi);
      setActiveByHand((current) => ({ ...current, [event.hand]: chord.id }));
    }
  }, [audio]);

  const handleVisionFrame = useCallback((frame: VisionFrame) => {
    setHands(frame.hands);
    routeGestures(gesture.update(frame.hands, frame.timestampMs));
  }, [gesture, routeGestures]);

  const start = useCallback(async (video: HTMLVideoElement) => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStatus('starting');
    setError(null);
    audio.onPitchFrame = setPitch;

    const [cameraResult, microphoneResult] = await Promise.allSettled([
      tracker.start(video, handleVisionFrame),
      audio.start(),
    ]);
    const nextCapabilities: CapabilityState = {
      camera: cameraResult.status === 'fulfilled' ? 'active' : 'error',
      microphone: microphoneResult.status === 'fulfilled' ? 'active' : 'error',
    };
    setCapabilities(nextCapabilities);

    if (cameraResult.status === 'rejected') setError(capabilityError('camera', cameraResult.reason));
    if (microphoneResult.status === 'rejected') setError(capabilityError('microphone', microphoneResult.reason));
    if (cameraResult.status === 'rejected' && microphoneResult.status === 'rejected') {
      startedRef.current = false;
      setStatus('idle');
      setError({
        capability: 'browser',
        message: 'Camera and microphone could not start. Check browser permissions and connected devices.',
        recoverable: true,
      });
    } else {
      setStatus('active');
    }
  }, [audio, handleVisionFrame, tracker]);

  const stop = useCallback(async () => {
    if (!startedRef.current && status === 'idle') return;
    setStatus('stopping');
    startedRef.current = false;
    routeGestures(gesture.reset());
    tracker.stop();
    await audio.stop();
    audio.onPitchFrame = null;
    setHands([]);
    setActiveByHand(EMPTY_ACTIVE);
    setPitch(null);
    setMonitoringState(false);
    setCapabilities(IDLE_CAPABILITIES);
    setError(null);
    setStatus('idle');
  }, [audio, gesture, routeGestures, status, tracker]);

  const setKeyName = useCallback((key: KeyName) => {
    deckRef.current = buildChordDeck(key);
    setKeyState(key);
    audio.setKey(key);
    for (const hand of ['left', 'right'] as const) {
      const active = activeByHand[hand];
      if (!active) continue;
      const chord = deckRef.current.find(({ id }) => id === active);
      if (chord) audio.attackChord(hand, chord.midi);
    }
  }, [activeByHand, audio]);

  const setChordVolume = useCallback((value: number) => {
    setChordVolumeState(value);
    audio.setChordVolume(value);
  }, [audio]);

  const setCorrectionStrength = useCallback((value: number) => {
    setCorrectionStrengthState(value);
    audio.setCorrection(value, mix);
  }, [audio, mix]);

  const setMix = useCallback((value: number) => {
    setMixState(value);
    audio.setCorrection(correctionStrength, value);
  }, [audio, correctionStrength]);

  const setMonitoring = useCallback((enabled: boolean) => {
    if (enabled && !headphonesConfirmed.current) return { needsHeadphones: true };
    setMonitoringState(enabled);
    audio.setMonitoring(enabled);
    return { needsHeadphones: false };
  }, [audio]);

  const confirmHeadphones = useCallback(() => {
    headphonesConfirmed.current = true;
  }, []);

  useEffect(() => () => {
    tracker.stop();
    void audio.stop();
  }, [audio, tracker]);

  const chords = useMemo(() => buildChordDeck(keyName), [keyName]);

  return {
    status,
    capabilities,
    error,
    hands,
    activeByHand,
    pitch,
    keyName,
    chords,
    chordVolume,
    correctionStrength,
    mix,
    monitoring,
    start,
    stop,
    setKeyName,
    setChordVolume,
    setCorrectionStrength,
    setMix,
    setMonitoring,
    confirmHeadphones,
    clearError: () => setError(null),
  };
}

export type PerformanceSession = ReturnType<typeof usePerformanceSession>;
