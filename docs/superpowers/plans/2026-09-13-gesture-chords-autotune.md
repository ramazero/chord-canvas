# Gesture Chords and Vocal Autotune Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a browser-only instrument that turns two-hand MediaPipe pinch gestures into fifth-octave chords and gently corrects live singing toward the same selected major key.

**Architecture:** A React/Vite client keeps media on-device. Pure music, gesture, and pitch modules feed stateful MediaPipe and Web Audio adapters; a session hook coordinates their lifecycle and presents stable state to focused UI components.

**Tech Stack:** TypeScript, React, Vite, Vitest, Testing Library, MediaPipe Tasks Vision, Web Audio API, AudioWorklet, Playwright.

**Spec:** `docs/superpowers/specs/2026-09-13-gesture-chords-autotune-design.md`

## Global Constraints

- Target current desktop Chromium browsers; no server, account, upload, recording, or saved user data.
- Request camera and microphone only after an explicit Start action.
- Keep all captured camera and microphone frames on the device.
- Default to C major and keep chord selection and vocal pitch targets on the same selected major key.
- Map thumb-to-index/middle/ring/little pinches on the left hand to I/ii/iii/IV and on the right hand to V/vi/vii°/upper I.
- Start chord roots in octave 5; allow close-position chord tones to extend into octave 6.
- Permit one sustained chord per hand and simultaneous chords across both hands.
- Keep microphone monitoring off by default and show a headphone reminder before enabling it.
- Favor natural, smoothed correction; bypass unvoiced or low-confidence frames and limit octave jumps.
- Stop must release media tracks, synth voices, audio processing, and visual state.
- Respect reduced-motion preferences and support laptop and tablet-width layouts.

## File Map

- `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`: build, test, and browser entry configuration.
- `src/main.tsx`, `src/App.tsx`, `src/styles.css`: application composition and visual system.
- `src/music/musicTheory.ts`: key, scale, MIDI, note-label, and chord generation.
- `src/gestures/gestureEngine.ts`: normalized pinch recognition and stable gesture events.
- `src/vision/handTracking.ts`: MediaPipe/webcam lifecycle and landmark delivery.
- `src/audio/pitchDetector.ts`: time-domain fundamental-frequency and confidence estimation.
- `src/audio/pitchCorrection.ts`: scale targeting and smoothed correction calculations.
- `src/audio/pitch-shifter.worklet.ts`: real-time granular pitch shifting.
- `src/audio/chordSynth.ts`: click-free two-hand chord synthesis.
- `src/audio/audioEngine.ts`: microphone, monitor, mix, limiter, and AudioWorklet lifecycle.
- `src/session/usePerformanceSession.ts`: orchestration and UI-facing session state.
- `src/components/PerformanceView.tsx`: camera, landmark canvas, and no-camera state.
- `src/components/ChordDeck.tsx`: eight mapped chord cards and active states.
- `src/components/AudioConsole.tsx`: transport, key, gain, monitoring, and pitch controls.
- `src/components/StatusBanner.tsx`: capability-specific errors and recovery actions.
- `src/**/*.test.ts(x)`: colocated unit and component tests.
- `e2e/performance.spec.ts`: mocked-media Chromium smoke tests.
- `README.md`: setup, browser support, privacy, headphones, and limitations.

---

### Task 1: Application shell and explicit media-start contract

**Files:**
- Create: `package.json`
- Create: `vite.config.ts`
- Create: `tsconfig.json`
- Create: `tsconfig.app.json`
- Create: `tsconfig.node.json`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/App.test.tsx`
- Create: `src/test/setup.ts`
- Create: `src/styles.css`

**Interfaces:**
- Consumes: none.
- Produces: `App` with a `Start camera + mic` button and no media access during initial render.

- [ ] **Step 1: Scaffold the Vite React TypeScript project and install test dependencies**

Run:

```bash
npm create vite@latest . -- --template react-ts
npm install
npm install @mediapipe/tasks-vision
npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @playwright/test
```

Preserve `docs/` and the existing Git history when Vite asks about a non-empty directory. Add scripts to `package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`, `"typecheck": "tsc -b"`, and `"test:e2e": "playwright test"`.

- [ ] **Step 2: Write the failing startup contract test**

```tsx
// src/App.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

describe('App startup', () => {
  it('does not request media before Start is pressed', () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    render(<App />);
    expect(screen.getByRole('button', { name: /start camera \+ mic/i })).toBeVisible();
    expect(screen.getByText(/processed locally/i)).toBeVisible();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
```

Configure Vitest in `vite.config.ts` with `environment: 'jsdom'`, `setupFiles: ['./src/test/setup.ts']`, and add `import '@testing-library/jest-dom/vitest';` to the setup file.

- [ ] **Step 3: Run the startup test and verify the contract fails**

Run: `npm test -- src/App.test.tsx`

Expected: FAIL because the application does not yet render the specified button and privacy copy.

- [ ] **Step 4: Implement the minimal accessible shell**

```tsx
// src/App.tsx
import { useState } from 'react';
import './styles.css';

export default function App() {
  const [requested, setRequested] = useState(false);
  return (
    <main className="app-shell">
      <header className="hero">
        <p className="eyebrow">GESTURE INSTRUMENT / LIVE VOICE</p>
        <h1>Hold the harmony.<br />Sing into the key.</h1>
        <p className="privacy">Camera and microphone are processed locally in this browser.</p>
        <button className="start-button" onClick={() => setRequested(true)}>
          {requested ? 'Starting…' : 'Start camera + mic'}
        </button>
      </header>
    </main>
  );
}
```

Define the dark stage background, high-contrast text, amber/coral left-hand variables, cyan/violet right-hand variables, focus-visible outlines, and a responsive `max-width: 1440px` shell in `src/styles.css`. Disable nonessential transitions inside `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 5: Run the test, typecheck, and commit**

Run: `npm test -- src/App.test.tsx && npm run typecheck`

Expected: both commands PASS.

```bash
git add package.json package-lock.json vite.config.ts tsconfig*.json index.html src
git commit -m "feat: scaffold local gesture instrument"
```

---

### Task 2: Major-key chord and pitch-target model

**Files:**
- Create: `src/music/musicTheory.ts`
- Create: `src/music/musicTheory.test.ts`

**Interfaces:**
- Consumes: none.
- Produces: `KeyName`, `Hand`, `Finger`, `ChordDefinition`, `KEYS`, `buildChordDeck(key)`, `midiToFrequency(midi)`, `midiToNoteName(midi)`, and `nearestScaleMidi(frequency, key)`.

- [ ] **Step 1: Write failing chord and targeting tests**

```ts
// src/music/musicTheory.test.ts
import { describe, expect, it } from 'vitest';
import { buildChordDeck, midiToNoteName, nearestScaleMidi } from './musicTheory';

describe('buildChordDeck', () => {
  it('maps both hands to the C-major diatonic deck with fifth-octave roots', () => {
    const deck = buildChordDeck('C');
    expect(deck.map((chord) => [chord.hand, chord.finger, chord.symbol, chord.midi])).toEqual([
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

  it('transposes the entire deck into D major', () => {
    expect(buildChordDeck('D').map((chord) => chord.midi[0])).toEqual([74, 76, 78, 79, 81, 83, 85, 86]);
  });
});

describe('pitch utilities', () => {
  it('labels middle A in the fifth octave', () => expect(midiToNoteName(81)).toBe('A5'));
  it('chooses the nearest C-major scale tone', () => expect(nearestScaleMidi(450, 'C')).toBe(69));
  it('crosses an octave boundary when C6 is closer than B5', () => expect(nearestScaleMidi(1035, 'C')).toBe(84));
});
```

- [ ] **Step 2: Run the music tests and verify they fail**

Run: `npm test -- src/music/musicTheory.test.ts`

Expected: FAIL because `musicTheory.ts` does not exist.

- [ ] **Step 3: Implement the immutable music model**

```ts
// src/music/musicTheory.ts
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
  C: 0, 'C♯': 1, D: 2, 'E♭': 3, E: 4, F: 5,
  'F♯': 6, G: 7, 'A♭': 8, A: 9, 'B♭': 10, B: 11,
};
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const SCALE = [0, 2, 4, 5, 7, 9, 11];
const QUALITIES = [[0, 4, 7], [0, 3, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7], [0, 3, 6]];
const SLOTS: Array<[Hand, Finger, ChordDefinition['degree'], number]> = [
  ['left', 'index', 'I', 0], ['left', 'middle', 'ii', 1],
  ['left', 'ring', 'iii', 2], ['left', 'little', 'IV', 3],
  ['right', 'index', 'V', 4], ['right', 'middle', 'vi', 5],
  ['right', 'ring', 'vii°', 6], ['right', 'little', 'I↑', 7],
];

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export function buildChordDeck(key: KeyName): ChordDefinition[] {
  const transpose = KEY_ROOT[key];
  return SLOTS.map(([hand, finger, degree, slot]) => {
    const scaleIndex = slot % 7;
    const root = 72 + transpose + SCALE[scaleIndex] + (slot === 7 ? 12 : 0);
    const midi = QUALITIES[scaleIndex].map((interval) => root + interval) as [number, number, number];
    const rootName = NOTE_NAMES[root % 12];
    const suffix = scaleIndex === 6 ? 'dim' : [1, 2, 5].includes(scaleIndex) ? 'm' : '';
    return {
      id: `${hand}-${finger}`,
      hand, finger, degree,
      symbol: slot === 7 ? `${rootName}⁶` : `${rootName}${suffix}`,
      midi,
      notes: midi.map(midiToNoteName) as [string, string, string],
    };
  });
}

export function nearestScaleMidi(frequency: number, key: KeyName): number {
  const detected = 69 + 12 * Math.log2(frequency / 440);
  const root = KEY_ROOT[key];
  const candidates = Array.from({ length: 25 }, (_, index) => Math.round(detected) - 12 + index)
    .filter((midi) => SCALE.includes(((midi - root) % 12 + 12) % 12));
  return candidates.reduce((best, midi) => Math.abs(midi - detected) < Math.abs(best - detected) ? midi : best);
}
```

- [ ] **Step 4: Run focused and full tests**

Run: `npm test -- src/music/musicTheory.test.ts && npm test`

Expected: all tests PASS.

- [ ] **Step 5: Commit the music model**

```bash
git add src/music
git commit -m "feat: add key-aware fifth-octave chord model"
```

---

### Task 3: Stable two-hand pinch gesture engine

**Files:**
- Create: `src/gestures/gestureEngine.ts`
- Create: `src/gestures/gestureEngine.test.ts`

**Interfaces:**
- Consumes: `Hand` and `Finger` from `src/music/musicTheory.ts`.
- Produces: `Landmark`, `TrackedHand`, `GestureEvent`, and `GestureEngine.update(hands, nowMs)` / `GestureEngine.reset()`.

- [ ] **Step 1: Write failing tests for normalization, hysteresis, and hand independence**

```ts
// src/gestures/gestureEngine.test.ts
import { describe, expect, it } from 'vitest';
import { GestureEngine, type Landmark, type TrackedHand } from './gestureEngine';

function hand(handedness: 'left' | 'right', pinch = 0.6): TrackedHand {
  const landmarks: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  landmarks[0] = { x: 0, y: 0.2, z: 0 };
  landmarks[9] = { x: 0, y: 1.2, z: 0 };
  landmarks[4] = { x: 0, y: 0, z: 0 };
  landmarks[8] = { x: pinch, y: 0, z: 0 };
  landmarks[12] = { x: 1, y: 0, z: 0 };
  landmarks[16] = { x: 1, y: 0, z: 0 };
  landmarks[20] = { x: 1, y: 0, z: 0 };
  return { handedness, score: 0.99, landmarks };
}

describe('GestureEngine', () => {
  it('requires two stable close frames before starting and two open frames before release', () => {
    const engine = new GestureEngine({ closeRatio: 0.38, openRatio: 0.5, stableFrames: 2, lostGraceMs: 120 });
    expect(engine.update([hand('left', 0.3)], 0)).toEqual([]);
    expect(engine.update([hand('left', 0.3)], 16)).toEqual([{ type: 'start', hand: 'left', finger: 'index' }]);
    expect(engine.update([hand('left', 0.45)], 32)).toEqual([]);
    expect(engine.update([hand('left', 0.7)], 48)).toEqual([]);
    expect(engine.update([hand('left', 0.7)], 64)).toEqual([{ type: 'release', hand: 'left', finger: 'index' }]);
  });

  it('tracks left and right hands independently', () => {
    const engine = new GestureEngine({ stableFrames: 1 });
    expect(engine.update([hand('left', 0.2), hand('right', 0.2)], 0)).toEqual([
      { type: 'start', hand: 'left', finger: 'index' },
      { type: 'start', hand: 'right', finger: 'index' },
    ]);
  });

  it('releases a missing hand only after the grace period', () => {
    const engine = new GestureEngine({ stableFrames: 1, lostGraceMs: 100 });
    engine.update([hand('right', 0.2)], 0);
    expect(engine.update([], 50)).toEqual([]);
    expect(engine.update([], 101)).toEqual([{ type: 'release', hand: 'right', finger: 'index' }]);
  });
});
```

- [ ] **Step 2: Verify gesture tests fail**

Run: `npm test -- src/gestures/gestureEngine.test.ts`

Expected: FAIL because `GestureEngine` is missing.

- [ ] **Step 3: Implement palm-normalized recognition**

Implement `GestureEngine` with these exact defaults and rules:

```ts
export interface Landmark { x: number; y: number; z: number; }
export interface TrackedHand { handedness: Hand; score: number; landmarks: Landmark[]; }
export type GestureEvent = { type: 'start' | 'change' | 'release'; hand: Hand; finger: Finger; previousFinger?: Finger };
export interface GestureOptions { closeRatio?: number; openRatio?: number; stableFrames?: number; lostGraceMs?: number; minScore?: number; }

const TIP_INDEX: Record<Finger, number> = { index: 8, middle: 12, ring: 16, little: 20 };
const FINGERS: Finger[] = ['index', 'middle', 'ring', 'little'];
```

Use 3D Euclidean distance from landmark 4 to each fingertip divided by distance from wrist landmark 0 to middle MCP landmark 9. Ignore hands with `score < 0.65` or fewer than 21 landmarks. Start the closest finger after two frames at or below `0.38`; retain it through the hysteresis band; release after two frames at or above `0.5`. Emit `change` when a different finger wins the close threshold. Track `lastSeenMs` per hand and release after `120 ms` missing. `reset()` returns release events for active hands and clears counters.

- [ ] **Step 4: Run tests and commit**

Run: `npm test -- src/gestures/gestureEngine.test.ts && npm test`

Expected: all tests PASS.

```bash
git add src/gestures
git commit -m "feat: recognize stable two-hand pinch gestures"
```

---

### Task 4: Vocal pitch detection and natural correction math

**Files:**
- Create: `src/audio/pitchDetector.ts`
- Create: `src/audio/pitchDetector.test.ts`
- Create: `src/audio/pitchCorrection.ts`
- Create: `src/audio/pitchCorrection.test.ts`

**Interfaces:**
- Consumes: `KeyName`, `midiToFrequency`, `midiToNoteName`, and `nearestScaleMidi` from `musicTheory`.
- Produces: `detectPitch(samples, sampleRate)`, `PitchReading`, and `PitchCorrection.update(reading, key, strength, nowMs)` / `reset()`.

- [ ] **Step 1: Write failing detector tests using generated signals**

```ts
// src/audio/pitchDetector.test.ts
import { describe, expect, it } from 'vitest';
import { detectPitch } from './pitchDetector';

function sine(hz: number, sampleRate = 48_000, length = 4096): Float32Array {
  return Float32Array.from({ length }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / sampleRate));
}

describe('detectPitch', () => {
  it('detects A4 within one percent', () => {
    const result = detectPitch(sine(440), 48_000);
    expect(result.voiced).toBe(true);
    expect(result.frequency).toBeCloseTo(440, 0);
    expect(result.confidence).toBeGreaterThan(0.8);
  });

  it('bypasses silence', () => {
    expect(detectPitch(new Float32Array(4096), 48_000)).toEqual({ voiced: false, frequency: 0, confidence: 0, rms: 0 });
  });
});
```

- [ ] **Step 2: Write failing scale-target and smoothing tests**

```ts
// src/audio/pitchCorrection.test.ts
import { describe, expect, it } from 'vitest';
import { PitchCorrection } from './pitchCorrection';

describe('PitchCorrection', () => {
  it('moves partway toward the nearest selected-key note', () => {
    const corrector = new PitchCorrection();
    const result = corrector.update({ voiced: true, frequency: 450, confidence: 0.95, rms: 0.2 }, 'C', 0.5, 100);
    expect(result.detectedNote).toBe('A4');
    expect(result.targetNote).toBe('A4');
    expect(result.ratio).toBeLessThan(1);
    expect(result.ratio).toBeGreaterThan(440 / 450);
  });

  it('returns unity for unvoiced input', () => {
    const result = new PitchCorrection().update({ voiced: false, frequency: 0, confidence: 0, rms: 0 }, 'C', 1, 0);
    expect(result).toMatchObject({ voiced: false, ratio: 1 });
  });

  it('limits correction to six semitones', () => {
    const result = new PitchCorrection().update({ voiced: true, frequency: 100, confidence: 1, rms: 0.3 }, 'C', 1, 0);
    expect(Math.abs(result.cents)).toBeLessThanOrEqual(600);
  });
});
```

- [ ] **Step 3: Run both suites and verify failure**

Run: `npm test -- src/audio/pitchDetector.test.ts src/audio/pitchCorrection.test.ts`

Expected: FAIL because both modules are missing.

- [ ] **Step 4: Implement detector and correction state**

In `pitchDetector.ts`, export:

```ts
export interface PitchReading { voiced: boolean; frequency: number; confidence: number; rms: number; }
export function detectPitch(samples: Float32Array, sampleRate: number): PitchReading;
```

Compute RMS and return the exact unvoiced object below `0.01`. Remove the mean, apply a Hann window, and use normalized autocorrelation over lags representing `80–1000 Hz`. Choose the best local correlation peak, refine its lag with parabolic interpolation, and treat correlation below `0.72` as unvoiced.

In `pitchCorrection.ts`, export:

```ts
export interface CorrectionFrame {
  voiced: boolean;
  detectedNote: string;
  targetNote: string;
  frequency: number;
  targetFrequency: number;
  cents: number;
  ratio: number;
}

export class PitchCorrection {
  update(reading: PitchReading, key: KeyName, strength: number, nowMs: number): CorrectionFrame;
  reset(): void;
}
```

Convert frequency to fractional MIDI, select `nearestScaleMidi`, clamp target distance to `±6` semitones, multiply by clamped strength `0–1`, and convert to a ratio with `2 ** (semitones / 12)`. Smooth the ratio with an exponential time constant of `90 ms`; reset to unity after `150 ms` unvoiced. Return cents as the unsmoothed detected-to-target distance times 100 so the UI shows tuning error clearly.

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/audio/pitchDetector.test.ts src/audio/pitchCorrection.test.ts && npm test`

Expected: all tests PASS.

```bash
git add src/audio/pitchDetector* src/audio/pitchCorrection*
git commit -m "feat: detect voice pitch and calculate smooth correction"
```

---

### Task 5: Click-free chord synth and pitch-shifting audio graph

**Files:**
- Create: `src/audio/chordSynth.ts`
- Create: `src/audio/chordSynth.test.ts`
- Create: `src/audio/audioEngine.ts`
- Create: `src/audio/audioEngine.test.ts`
- Create: `src/audio/pitch-shifter.worklet.ts`

**Interfaces:**
- Consumes: chord MIDI values, `midiToFrequency`, `detectPitch`, and `CorrectionFrame.ratio`.
- Produces: `ChordSynth.attack(hand, midi)`, `release(hand)`, `releaseAll()`, `setVolume(value)`, plus `AudioEngine.start()`, `stop()`, `attackChord(hand, midi)`, `releaseChord(hand)`, `setMonitoring(enabled)`, `setCorrection(strength, mix)`, `setKey(key)`, `setChordVolume(value)`, and `onPitchFrame`.

- [ ] **Step 1: Write failing lifecycle tests with a small fake AudioContext**

```ts
// src/audio/chordSynth.test.ts
import { describe, expect, it, vi } from 'vitest';
import { ChordSynth } from './chordSynth';

it('releases the previous left-hand voice before replacing it', () => {
  const release = vi.fn();
  const factory = vi.fn(() => ({ release, stop: vi.fn() }));
  const synth = new ChordSynth({ currentTime: 0 } as AudioContext, {} as AudioNode, factory);
  synth.attack('left', [72, 76, 79]);
  synth.attack('left', [74, 77, 81]);
  expect(factory).toHaveBeenCalledTimes(2);
  expect(release).toHaveBeenCalledTimes(1);
});
```

```ts
// src/audio/audioEngine.test.ts
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './audioEngine';

it('stops every input track and releases all chord voices', async () => {
  const stop = vi.fn();
  const media = { getTracks: () => [{ stop }] } as unknown as MediaStream;
  const context = { currentTime: 0, resume: vi.fn(), close: vi.fn() } as unknown as AudioContext;
  const engine = new AudioEngine({ getUserMedia: vi.fn().mockResolvedValue(media), createContext: () => context });
  await engine.start();
  await engine.stop();
  expect(stop).toHaveBeenCalledOnce();
  expect(engine.state).toBe('idle');
});
```

- [ ] **Step 2: Run audio lifecycle tests and verify failure**

Run: `npm test -- src/audio/chordSynth.test.ts src/audio/audioEngine.test.ts`

Expected: FAIL because the audio classes are missing.

- [ ] **Step 3: Implement the chord synth**

Create one voice per hand. Each of the three MIDI notes uses a triangle oscillator at gain `0.8` and a sine oscillator detuned by `-7` cents at gain `0.2`; sum them through a `BiquadFilterNode` low-pass at `2200 Hz` and a voice gain envelope. On attack, ramp voice gain from `0.0001` to `0.16` over `35 ms`; on release, cancel scheduled values, hold current gain, ramp to `0.0001` over `180 ms`, and stop all six oscillators after `220 ms`. Connect both hands to a shared volume gain. Clamp volume `0–1` and use `setTargetAtTime` with `0.02` seconds. Keep injectable voice creation so the test does not require Web Audio in JSDOM.

- [ ] **Step 4: Implement the AudioWorklet pitch shifter**

In `pitch-shifter.worklet.ts`, register `natural-pitch-shifter`. Maintain a 4096-sample circular buffer per channel, two overlapping read heads separated by half a `1024`-sample Hann grain, and a smoothed `ratio` AudioParam with range `0.5–2`. Write each incoming sample once; advance read heads by `ratio`; crossfade grains with complementary Hann windows; wrap all indices. For no input or unity ratio, keep the same buffered path to avoid routing discontinuities.

Expose this exact parameter descriptor:

```ts
static get parameterDescriptors(): AudioParamDescriptor[] {
  return [{ name: 'ratio', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' }];
}
```

- [ ] **Step 5: Implement the audio engine and safe routing**

`AudioEngine.start()` creates/resumes one `AudioContext`, loads the worklet with `new URL('./pitch-shifter.worklet.ts', import.meta.url)`, and requests `{ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }`. Route microphone source to both an analyser and the pitch shifter. Route dry and wet gains into a monitor gain that defaults to zero, then through a dynamics compressor limiter to destination. Connect chord synth directly to the limiter. Use `fftSize = 4096`, analyze with `requestAnimationFrame`, and emit correction/UI frames at most 30 times per second. Schedule the worklet ratio from `PitchCorrection.update` with `setTargetAtTime(ratio, currentTime, 0.09)`.

Constructor dependencies must be:

```ts
interface AudioEngineDeps {
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createContext?: () => AudioContext;
  requestFrame?: typeof requestAnimationFrame;
  cancelFrame?: typeof cancelAnimationFrame;
}
```

If `createContext` is absent, use `new AudioContext()`. If the fake context lacks worklet APIs, skip node construction but preserve tested lifecycle state. `setMonitoring(false)` sets monitor gain to zero. `setCorrection(strength, mix)` clamps both values and makes dry gain `1 - mix`, wet gain `mix`. `stop()` cancels analysis, stops tracks, releases voices, disconnects nodes, closes the context, clears pitch state, and becomes `idle` even if a disconnect fails.

- [ ] **Step 6: Run audio tests, full tests, and commit**

Run: `npm test -- src/audio/chordSynth.test.ts src/audio/audioEngine.test.ts && npm test && npm run typecheck`

Expected: all commands PASS.

```bash
git add src/audio
git commit -m "feat: add chord synthesis and live correction audio graph"
```

---

### Task 6: MediaPipe two-hand tracker and mirrored overlay data

**Files:**
- Create: `src/vision/handTracking.ts`
- Create: `src/vision/handTracking.test.ts`
- Create: `scripts/prepare-mediapipe.mjs`

**Interfaces:**
- Consumes: `TrackedHand` from the gesture engine.
- Produces: `HandTracker.start(video, onFrame)`, `stop()`, `state`, and `VisionFrame { hands, timestampMs }`.

- [ ] **Step 1: Write failing webcam lifecycle and handedness tests**

```ts
// src/vision/handTracking.test.ts
import { describe, expect, it, vi } from 'vitest';
import { HandTracker, normalizeHandedness } from './handTracking';

it('keeps physical handedness stable for a mirrored preview', () => {
  expect(normalizeHandedness('Left')).toBe('left');
  expect(normalizeHandedness('Right')).toBe('right');
});

it('stops webcam tracks and cancels the inference frame', async () => {
  const stop = vi.fn();
  const cancelFrame = vi.fn();
  const tracker = new HandTracker({
    getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] } as unknown as MediaStream),
    createLandmarker: vi.fn().mockResolvedValue({ detectForVideo: vi.fn(), close: vi.fn() }),
    requestFrame: vi.fn(() => 9),
    cancelFrame,
  });
  await tracker.start(document.createElement('video'), vi.fn());
  tracker.stop();
  expect(stop).toHaveBeenCalledOnce();
  expect(cancelFrame).toHaveBeenCalledWith(9);
});
```

- [ ] **Step 2: Run the vision suite and verify failure**

Run: `npm test -- src/vision/handTracking.test.ts`

Expected: FAIL because the tracker is missing.

- [ ] **Step 3: Implement MediaPipe loading and frame conversion**

Use `FilesetResolver.forVisionTasks('/mediapipe/wasm')` and `HandLandmarker.createFromOptions` with model asset `/models/hand_landmarker.task`, `runningMode: 'VIDEO'`, `numHands: 2`, and minimum detection/presence/tracking confidences of `0.6`. Create `scripts/prepare-mediapipe.mjs` to copy `node_modules/@mediapipe/tasks-vision/wasm` recursively to `public/mediapipe/wasm` and download `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` to `public/models/hand_landmarker.task` only when the model is absent. Add `"prepare:mediapipe": "node scripts/prepare-mediapipe.mjs"` and `"postinstall": "npm run prepare:mediapipe"` to `package.json`, then run `npm run prepare:mediapipe`. The script must check `response.ok`, write through a temporary file in `public/models`, and rename it only after the complete response is received.

Request `{ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }`. Attach the stream to `video.srcObject`, await `video.play()`, and run `detectForVideo(video, performance.now())` only when `video.currentTime` changes. Convert categories and landmarks into `TrackedHand[]`; do not swap Left/Right labels because CSS mirroring affects presentation only. Call `onFrame` with no more than two hands. `stop()` cancels animation, stops tracks, closes the landmarker, clears `srcObject`, and becomes `idle`.

- [ ] **Step 4: Run tests and commit**

Run: `npm test -- src/vision/handTracking.test.ts && npm test && npm run typecheck`

Expected: all commands PASS.

```bash
git add package.json package-lock.json public src/vision
git commit -m "feat: track two hands locally with MediaPipe"
```

---

### Task 7: Performance session orchestration

**Files:**
- Create: `src/session/usePerformanceSession.ts`
- Create: `src/session/usePerformanceSession.test.tsx`

**Interfaces:**
- Consumes: `HandTracker`, `GestureEngine`, `AudioEngine`, and `buildChordDeck`.
- Produces: `PerformanceSession` with `status`, `capabilities`, `error`, `hands`, `activeByHand`, `pitch`, settings, and typed control methods.

- [ ] **Step 1: Write a failing integration test for gesture-to-chord routing and cleanup**

```tsx
// src/session/usePerformanceSession.test.tsx
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePerformanceSession } from './usePerformanceSession';

it('routes a left index start to the tonic and releases everything on stop', async () => {
  let visionFrame: ((frame: { hands: never[]; timestampMs: number }) => void) | undefined;
  const tracker = { start: vi.fn(async (_video, cb) => { visionFrame = cb; }), stop: vi.fn() };
  const gesture = { update: vi.fn(() => [{ type: 'start', hand: 'left', finger: 'index' }]), reset: vi.fn(() => []) };
  const audio = { start: vi.fn(), stop: vi.fn(), attackChord: vi.fn(), releaseChord: vi.fn(), setKey: vi.fn() };
  const { result } = renderHook(() => usePerformanceSession({ tracker, gesture, audio } as never));
  const video = document.createElement('video');
  await act(() => result.current.start(video));
  act(() => visionFrame?.({ hands: [], timestampMs: 10 }));
  expect(audio.attackChord).toHaveBeenCalledWith('left', [72, 76, 79]);
  await act(() => result.current.stop());
  expect(tracker.stop).toHaveBeenCalledOnce();
  expect(audio.stop).toHaveBeenCalledOnce();
});
```

- [ ] **Step 2: Run the session test and verify failure**

Run: `npm test -- src/session/usePerformanceSession.test.tsx`

Expected: FAIL because the hook is missing.

- [ ] **Step 3: Implement session state and partial-capability recovery**

Export:

```ts
export type SessionStatus = 'idle' | 'starting' | 'active' | 'stopping';
export interface CapabilityState { camera: 'idle' | 'active' | 'error'; microphone: 'idle' | 'active' | 'error'; }
export interface SessionError { capability: 'camera' | 'microphone' | 'browser'; message: string; recoverable: boolean; }
```

`start(video)` sets `starting`, checks `navigator.mediaDevices`, `AudioContext`, and `AudioWorkletNode`, then starts vision and audio independently with `Promise.allSettled`. It becomes active if either succeeds and reports a capability-specific error for the failed side. Vision frames update renderable hands, run gesture events, and call `attackChord`/`releaseChord` with the current deck. Audio pitch frames update detected/target UI state. Key, chord volume, correction strength, and wet/dry setters update state and adapters immediately.

`setMonitoring(true)` must return `{ needsHeadphones: true }` until `confirmHeadphones()` has been called; after confirmation, it enables monitoring. `stop()` is idempotent, stops both adapters, resets hands/active/pitch/error/capabilities, and returns to `idle`. Component unmount invokes `stop()`.

- [ ] **Step 4: Test all-settled failure behavior and commit**

Add cases asserting camera denial leaves microphone capability active, microphone denial leaves camera capability active, and total failure returns to idle with a browser/capability error. Run:

`npm test -- src/session/usePerformanceSession.test.tsx && npm test && npm run typecheck`

Expected: all commands PASS.

```bash
git add src/session
git commit -m "feat: coordinate gesture and voice performance session"
```

---

### Task 8: Camera stage, landmark overlay, and chord deck

**Files:**
- Create: `src/components/PerformanceView.tsx`
- Create: `src/components/PerformanceView.test.tsx`
- Create: `src/components/ChordDeck.tsx`
- Create: `src/components/ChordDeck.test.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: video ref, `TrackedHand[]`, `ChordDefinition[]`, active left/right chord IDs, and camera capability.
- Produces: accessible performance visuals; no business-state mutation beyond the video ref.

- [ ] **Step 1: Write failing visual-state component tests**

```tsx
// src/components/ChordDeck.test.tsx
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { buildChordDeck } from '../music/musicTheory';
import { ChordDeck } from './ChordDeck';

it('labels eight gestures and exposes the active chord', () => {
  render(<ChordDeck chords={buildChordDeck('C')} active={{ left: 'left-index', right: null }} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(8);
  expect(screen.getByText('C')).toHaveAttribute('data-active', 'true');
  expect(screen.getByText('Bdim')).toBeVisible();
});
```

```tsx
// src/components/PerformanceView.test.tsx
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRef } from 'react';
import { PerformanceView } from './PerformanceView';

it('shows actionable camera guidance when camera access failed', () => {
  render(<PerformanceView videoRef={createRef()} hands={[]} camera="error" />);
  expect(screen.getByText(/camera unavailable/i)).toBeVisible();
});
```

- [ ] **Step 2: Run component tests and verify failure**

Run: `npm test -- src/components/ChordDeck.test.tsx src/components/PerformanceView.test.tsx`

Expected: FAIL because both components are missing.

- [ ] **Step 3: Implement chord cards and a high-DPI mirrored overlay**

`ChordDeck` renders two labeled four-card lists. Each card shows finger name, degree, symbol, and joined notes; set `data-active`, `aria-current="true"` when active, and a hand-specific CSS variable.

`PerformanceView` renders `<video muted playsInline>` with CSS `transform: scaleX(-1)` and a canvas overlay. Resize the canvas to its CSS size times `devicePixelRatio`. Clear and redraw on hands/size changes. Mirror each x coordinate with `(1 - landmark.x) * width`, draw standard MediaPipe hand connections, color left warm and right cool, and emphasize the thumb-to-active-fingertip segment. Render a neutral stage message for idle and an error panel for camera failure.

- [ ] **Step 4: Compose the performance grid in App**

Instantiate the session hook in `App`, pass its video ref into `start`, and render the hero/transport above a two-column stage containing `PerformanceView` and `ChordDeck`. Keep camera content first in DOM order. At widths below `900px`, stack the stage and cards. Use `aspect-ratio: 16 / 9`, `object-fit: cover`, and minimum 44px interactive targets.

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/components/ChordDeck.test.tsx src/components/PerformanceView.test.tsx && npm test && npm run typecheck`

Expected: all commands PASS.

```bash
git add src/App.tsx src/styles.css src/components
git commit -m "feat: add mirrored hand stage and live chord deck"
```

---

### Task 9: Audio console, pitch feedback, errors, and headphone gate

**Files:**
- Create: `src/components/AudioConsole.tsx`
- Create: `src/components/AudioConsole.test.tsx`
- Create: `src/components/StatusBanner.tsx`
- Create: `src/components/StatusBanner.test.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `PerformanceSession` settings, pitch, status, capability state, and control callbacks.
- Produces: accessible user controls, headphone confirmation dialog, pitch visualization, and retry/stop actions.

- [ ] **Step 1: Write failing control and safety tests**

```tsx
// src/components/AudioConsole.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { AudioConsole } from './AudioConsole';

it('asks for headphone confirmation before enabling monitoring', async () => {
  const onMonitorChange = vi.fn().mockReturnValue({ needsHeadphones: true });
  render(<AudioConsole status="active" microphone="active" keyName="C" chordVolume={0.65} correctionStrength={0.45} mix={0.7} monitoring={false} pitch={null} onKeyChange={vi.fn()} onChordVolumeChange={vi.fn()} onCorrectionStrengthChange={vi.fn()} onMixChange={vi.fn()} onMonitorChange={onMonitorChange} onConfirmHeadphones={vi.fn()} />);
  await userEvent.click(screen.getByRole('switch', { name: /monitor corrected voice/i }));
  expect(screen.getByRole('dialog', { name: /use headphones/i })).toBeVisible();
});
```

```tsx
// src/components/StatusBanner.test.tsx
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { StatusBanner } from './StatusBanner';

it('offers retry for a recoverable microphone error', () => {
  render(<StatusBanner error={{ capability: 'microphone', message: 'Microphone permission was denied.', recoverable: true }} onRetry={vi.fn()} />);
  expect(screen.getByRole('button', { name: /retry microphone/i })).toBeVisible();
});
```

- [ ] **Step 2: Run console tests and verify failure**

Run: `npm test -- src/components/AudioConsole.test.tsx src/components/StatusBanner.test.tsx`

Expected: FAIL because both components are missing.

- [ ] **Step 3: Implement the audio console and pitch path visualization**

Render a twelve-key select from `KEYS`; range sliders with visible numeric values for chord volume, natural correction (`0–100%`, default `45%`), and corrected-voice mix (`0–100%`, default `70%`); and a `role="switch"` monitor button disabled unless microphone capability is active. Pitch feedback has detected note, target note, signed cents, and an SVG line from detected to target. When pitch is null, show `Sing to see your pitch`.

On the first monitor request, open an accessible modal dialog with `Use headphones` heading, `Cancel`, and `I'm wearing headphones`. Confirmation calls `onConfirmHeadphones()` and then `onMonitorChange(true)`. Preserve keyboard focus and close on Escape.

- [ ] **Step 4: Implement status and complete App composition**

`StatusBanner` uses `role="status"` for readiness and `role="alert"` for errors. Capability errors say whether chords or vocal correction remain available and offer a capability-specific retry. `App` renders Start while idle, Stop while active, disables transport while starting/stopping, and includes the banner, performance grid, audio console, and footer privacy/latency note. Use a warm/cool split accent without gradients, frosted solid panels, generous negative space, and no excessive pill containers.

- [ ] **Step 5: Run UI tests, typecheck, and commit**

Run: `npm test -- src/components && npm test && npm run typecheck`

Expected: all commands PASS.

```bash
git add src/App.tsx src/styles.css src/components
git commit -m "feat: add safe vocal controls and live pitch feedback"
```

---

### Task 10: Browser smoke tests, asset/privacy verification, and documentation

**Files:**
- Create: `playwright.config.ts`
- Create: `e2e/performance.spec.ts`
- Create: `README.md`
- Modify: `package.json`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: complete application.
- Produces: reproducible Chromium verification and user setup documentation.

- [ ] **Step 1: Write failing mocked-media smoke tests**

```ts
// e2e/performance.spec.ts
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const track = { stop() {}, addEventListener() {} };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: async () => stream }, configurable: true,
    });
  });
});

test('starts only after consent and exposes the performance controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/processed locally/i)).toBeVisible();
  await page.getByRole('button', { name: /start camera \+ mic/i }).click();
  await expect(page.getByLabel(/musical key/i)).toHaveValue('C');
  await expect(page.getByText(/left hand/i)).toBeVisible();
  await expect(page.getByText(/right hand/i)).toBeVisible();
});

test('stacks the performance layout at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  await expect(page.locator('main')).toHaveScreenshot('tablet-idle.png');
});
```

- [ ] **Step 2: Configure Playwright and verify the smoke suite initially fails**

Set `webServer.command` to `npm run dev -- --host 127.0.0.1`, `webServer.url` to `http://127.0.0.1:5173`, use Chromium only, and set screenshot comparisons to allow a maximum difference ratio of `0.01`.

Run: `npx playwright install chromium && npm run test:e2e`

Expected: the first run FAILS until browser media/worklet fallbacks and baseline screenshot are finalized.

- [ ] **Step 3: Complete browser fallbacks and make the smoke suite pass**

Ensure unsupported AudioWorklet displays the exact message `Live pitch correction requires a current Chromium browser.` while chord synthesis remains available. Ensure camera/model startup failure does not block the audio console, and microphone failure does not block the camera stage. Generate and review the tablet screenshot baseline only after confirming there is no clipping, horizontal scrolling, hidden focus outline, or text collision.

Run: `npm run test:e2e`

Expected: all Chromium smoke tests PASS.

- [ ] **Step 4: Write operator documentation**

Document Node/npm prerequisites, `npm install`, `npm run dev`, `npm test`, `npm run test:e2e`, and `npm run build`. Explain the eight gestures, major-key mapping, fifth-octave voicing, headphone requirement, browser permissions, local-only media handling, and how to recover from denied permissions. State that the granular shifter favors low latency and natural gentle correction but is not studio-grade formant-preserving autotune.

- [ ] **Step 5: Run the complete release verification**

Run:

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e
git status --short
```

Expected: unit/integration tests PASS, TypeScript PASS, production build PASS, Chromium tests PASS, and only the intentional README/Playwright/package changes are uncommitted.

- [ ] **Step 6: Commit the verified application**

```bash
git add README.md playwright.config.ts e2e package.json package-lock.json .gitignore
git commit -m "test: verify browser performance flow"
```

Run: `git status --short`

Expected: no output.

---

## Final Review Checklist

- [ ] Confirm all eight pinch mappings match the approved spec in C and after transposition.
- [ ] Confirm both hands can sustain chords simultaneously and each hand changes/release independently.
- [ ] Confirm camera/microphone are untouched before Start and every track stops after Stop.
- [ ] Confirm monitoring is off by default and gated by headphone confirmation.
- [ ] Confirm correction bypasses silence/low-confidence frames and smoothly approaches scale notes.
- [ ] Confirm no code path uploads or records camera or microphone data.
- [ ] Confirm current Chromium build, tests, responsive smoke test, and reduced-motion behavior pass.
