# Gesture Chords and Vocal Autotune — Design Specification

## Goal

Build a browser-only musical instrument that uses a webcam to recognize two hands, turns thumb-to-fingertip pinches into chords voiced from the fifth octave, and applies natural-sounding pitch correction to live microphone input. Camera and microphone data stay on the device.

## Product Scope

The first version is a single-page local web app for current desktop Chromium browsers. It requires no account, server, recording, upload, or saved user data.

The performer can:

- start and stop camera and microphone capture explicitly;
- see a mirrored camera preview with MediaPipe hand landmarks;
- trigger four chords with each hand by pinching the thumb to the index, middle, ring, or little finger;
- select a musical key that controls both chord transposition and vocal pitch targets;
- hear synthesized chords and optionally monitor a gently pitch-corrected microphone signal;
- adjust chord volume, correction strength, and wet/dry vocal mix;
- see the detected vocal note, correction target, and tuning offset.

Headphones are recommended whenever voice monitoring is enabled to prevent acoustic feedback.

## Musical Mapping

The selected key defaults to C major. Eight gestures map to the diatonic progression below:

| Hand | Finger pinched to thumb | Scale degree | C-major example |
| --- | --- | --- | --- |
| Left | Index | I | C major |
| Left | Middle | ii | D minor |
| Left | Ring | iii | E minor |
| Left | Little | IV | F major |
| Right | Index | V | G major |
| Right | Middle | vi | A minor |
| Right | Ring | vii° | B diminished |
| Right | Little | Upper I | C major, upper voicing |

Chord roots start in octave 5. Chord tones may extend into octave 6 where the natural close-position voicing requires it. The upper tonic begins one octave above the first tonic. Changing key transposes every chord and sets the permitted autotune notes to that key's major scale.

A pinch starts a chord. Opening the pinch releases it through a short envelope. Each hand can sustain one chord at a time; pinching a different finger on the same hand changes the active chord. Both hands may play simultaneously.

## Interaction Design

The main screen has three areas:

1. **Performance view:** a large, mirrored camera feed with hand landmarks and finger-to-chord labels positioned at the sides.
2. **Chord deck:** eight cards grouped by hand. Active chords illuminate and show their current note names.
3. **Audio console:** start/stop, key, chord volume, voice monitor, correction strength, wet/dry mix, and live pitch readout.

Before startup, the app shows a concise privacy note and a Start button. The app requests camera and microphone permissions only after that button is pressed. A first-run headphone reminder appears before enabling voice monitoring.

Status indicators distinguish ready, starting, active, and error states. The UI remains usable when only one input is available: camera failure disables gestures but preserves the audio controls, while microphone failure disables autotune but preserves chord performance.

## Architecture

The app is a Vite and TypeScript single-page application. It uses MediaPipe Tasks Vision for local hand-landmark inference and the Web Audio API for all synthesis and microphone processing.

Modules have narrow responsibilities:

- `handTracking`: owns webcam setup, MediaPipe lifecycle, and normalized landmark frames.
- `gestureEngine`: converts landmarks into handedness-aware pinch start, change, and release events.
- `musicTheory`: creates diatonic chord spellings, MIDI pitches, and selected-key scale targets.
- `chordSynth`: manages polyphonic oscillators, filtering, gain envelopes, and simultaneous left/right voices.
- `pitchDetector`: estimates the microphone fundamental frequency and confidence from audio frames.
- `pitchCorrector`: chooses scale targets and applies smoothed, strength-limited pitch shifting in an AudioWorklet.
- `audioEngine`: owns the audio graph, device lifecycle, volumes, and wet/dry routing.
- UI components: render controls, camera overlays, chord state, pitch state, and actionable errors.

The browser receives MediaPipe runtime and model assets as normal build dependencies or static assets. No captured image or audio frame is sent over the network.

## Data Flow

The visual path is:

`webcam → MediaPipe landmarks → handedness normalization → pinch hysteresis → chord event → chord synth + UI`

The vocal path is:

`microphone → analysis frames → pitch/confidence → nearest selected-scale note → smoothed correction ratio → pitch shifter → wet/dry mixer → headphones`

The original microphone signal is used only for the dry monitor path. Voice monitoring is off by default.

## Gesture Stability

Pinch distance is normalized by palm size so it works at different camera distances. Separate close and open thresholds provide hysteresis. A gesture must remain stable for a small number of frames before activation, and a short per-finger cooldown prevents rapid retriggering. Low-confidence or missing hands release their active chord after a brief grace period rather than immediately.

MediaPipe handedness is reconciled with the mirrored preview so the labels always match the performer's physical left and right hands.

## Natural Pitch Correction

Pitch detection runs only when microphone input is active. Frames below a confidence or input-level threshold are treated as unvoiced and receive no correction. Voiced frames target the nearest pitch class in the selected major scale while preserving the detected octave.

Correction strength limits how far the signal moves toward the target. Target transitions and pitch ratios are smoothed over time to avoid robotic note snapping. A maximum correction interval prevents unstable octave jumps. The wet/dry control blends corrected and original voice; both monitoring paths are muted when voice monitoring is disabled.

The first version prioritizes low latency and musical usability over studio-grade formant preservation. The UI describes the feature as live pitch correction rather than promising professional vocal production quality.

## Audio Safety and Lifecycle

Audio starts only after a user gesture, as required by browsers. Master output uses conservative default gain and a limiter. Enabling microphone monitoring presents a headphone reminder. Stop disconnects tracks, releases active synth voices, suspends processing, and clears visual state.

The app handles:

- denied or dismissed camera/microphone permissions;
- no camera or microphone device;
- unsupported MediaPipe, AudioWorklet, or required Web Audio features;
- a device stream ending during a session;
- MediaPipe model-loading failure;
- low-confidence hand or pitch input.

Errors identify the affected capability and offer a retry when recovery is possible.

## Visual Direction

The interface uses a dark stage-like background, warm amber and coral highlights for the left hand, and cyan and violet highlights for the right hand. Large typography and high-contrast chord cards keep the state readable at arm's length. Motion is restrained: chord cards bloom on attack, hand connectors pulse during a pinch, and pitch correction is shown by a small animated path from detected to target note. Reduced-motion preferences are respected.

The layout adapts to laptop and tablet-width screens. On narrow screens, the camera remains first and controls stack below it.

## Testing and Acceptance Criteria

Unit tests cover:

- all major-key diatonic chord mappings and octave placement;
- nearest permitted scale-note selection across octave boundaries;
- correction-strength and smoothing calculations;
- normalized pinch distance, hysteresis, cooldown, and hand mapping;
- audio and media lifecycle state transitions.

Integration tests use synthetic landmarks and pitch sequences to verify that gesture events activate the expected chord and that key changes update both chord and correction targets.

The production build must complete without TypeScript errors. A Chromium smoke test must confirm startup, responsive layout, permission guidance, control behavior, and graceful operation with mocked media inputs.

The app is accepted when:

- two tracked hands can independently hold or change their assigned chords;
- each of the eight pinch gestures activates the labeled chord in the selected key;
- chords have fifth-octave roots and click-free attack/release;
- voiced microphone input produces a stable detected and target note;
- natural correction responds to strength and wet/dry controls without abrupt note jumps;
- camera and microphone remain local and inactive until explicit startup;
- stopping the session releases media devices and silences all output.

## Explicit Non-Goals

- recording, exporting, or sharing performances;
- MIDI input/output;
- cloud processing, accounts, or collaboration;
- chromatic, minor, or custom scales in the first version;
- mobile-browser optimization;
- studio-grade formant-corrected vocal production.
