# Chord Canvas

Chord Canvas is a browser-only performance instrument. MediaPipe tracks two hands from the webcam, eight thumb-to-fingertip pinches play key-relative chords with fifth-octave roots, and a low-latency Web Audio path gently moves a live singing voice toward the same major scale.

## Run it

Requirements: Node.js 20 or newer, npm, a webcam, a microphone, and a current desktop Chromium browser.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Press **Start camera + mic** to grant device access. Camera and microphone access never starts on page load.

Useful verification commands:

```bash
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

## Play chords

Hold both hands in the camera view and touch a fingertip to its thumb. Open the pinch to release.

| Hand | Index | Middle | Ring | Pinky |
| --- | --- | --- | --- | --- |
| Left | I | ii | iii | IV |
| Right | V | vi | vii° | upper I |

In the default C major key, those gestures play C, Dm, Em, F, G, Am, Bdim, and an upper C. Chord roots begin in octave 5. Both hands can sustain a chord at the same time. Changing the musical key transposes the chord deck and the voice correction targets together.

## Use voice correction

Sing into the microphone and watch the detected and target notes in the center console. **Natural correction** controls how far the voice moves toward a permitted scale note. **Corrected voice mix** blends corrected and original microphone signals.

Monitoring is off by default. Wear headphones before enabling **Monitor corrected voice**—speaker playback can feed back into the microphone at high volume.

This app uses a lightweight granular pitch shifter built for responsive musical feedback. It intentionally applies gentle smoothing, bypasses silence and uncertain pitch, and limits extreme corrections. It is not a studio-grade, formant-preserving vocal production tool.

## Privacy and browser permissions

Video frames are processed by MediaPipe in the browser. Audio frames are analyzed and shifted with the Web Audio API. The app does not record, upload, or save camera or microphone data. MediaPipe runtime/model files and the interface font may be downloaded when the app starts, but captured media never enters those network requests.

If one permission is denied, the other side remains usable: camera failure still allows vocal controls, while microphone failure still allows hand-played chords. To retry a denied permission, enable the device under the site's browser permissions and use the retry action. **Stop session** releases camera and microphone tracks and silences all audio.

## Troubleshooting

- Use `localhost` or HTTPS; browsers block camera and microphone access on insecure origins.
- Close other apps that may have exclusive control of the webcam or microphone.
- If hand labels appear reversed with an unusual capture device, disable any hardware-level mirroring. Chord Canvas already reconciles MediaPipe's mirrored-input handedness convention for a standard raw webcam feed.
- If monitored audio crackles, close CPU-heavy tabs and lower the corrected voice mix.
- Use headphones and begin with a low system volume.
