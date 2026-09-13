import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import type { Hand } from '../music/musicTheory';
import type { TrackedHand } from '../gestures/gestureEngine';

export type HandTrackerState = 'idle' | 'starting' | 'active';

export interface VisionFrame {
  hands: TrackedHand[];
  timestampMs: number;
}

interface LandmarkerAdapter {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): Pick<HandLandmarkerResult, 'landmarks' | 'handedness'>;
  close(): void;
}

export interface HandTrackerDeps {
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createLandmarker?: () => Promise<LandmarkerAdapter>;
  requestFrame?: typeof requestAnimationFrame;
  cancelFrame?: typeof cancelAnimationFrame;
}

const WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL_PATH = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export function normalizeHandedness(label: string): Hand {
  return label.toLowerCase() === 'left' ? 'right' : 'left';
}

async function createDefaultLandmarker(): Promise<HandLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.6,
  });
}

export class HandTracker {
  state: HandTrackerState = 'idle';
  private readonly deps: Required<Pick<HandTrackerDeps, 'requestFrame' | 'cancelFrame'>> & HandTrackerDeps;
  private stream: MediaStream | null = null;
  private landmarker: LandmarkerAdapter | null = null;
  private video: HTMLVideoElement | null = null;
  private onFrame: ((frame: VisionFrame) => void) | null = null;
  private animationFrame: number | null = null;
  private lastVideoTime = -1;

  constructor(deps: HandTrackerDeps = {}) {
    this.deps = {
      ...deps,
      requestFrame: deps.requestFrame ?? globalThis.requestAnimationFrame.bind(globalThis),
      cancelFrame: deps.cancelFrame ?? globalThis.cancelAnimationFrame.bind(globalThis),
    };
  }

  async start(video: HTMLVideoElement, onFrame: (frame: VisionFrame) => void): Promise<void> {
    if (this.state !== 'idle') return;
    this.state = 'starting';
    const getUserMedia = this.deps.getUserMedia ?? navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices);
    if (!getUserMedia) {
      this.state = 'idle';
      throw new Error('Camera access is unavailable in this browser.');
    }

    try {
      const [stream, landmarker] = await Promise.all([
        getUserMedia({
          audio: false,
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        }),
        (this.deps.createLandmarker ?? createDefaultLandmarker)(),
      ]);
      this.stream = stream;
      this.landmarker = landmarker;
      this.video = video;
      this.onFrame = onFrame;
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      this.state = 'active';
      this.animationFrame = this.deps.requestFrame(this.detect);
    } catch (error) {
      this.stream?.getTracks().forEach((track) => track.stop());
      this.landmarker?.close();
      this.clearState();
      throw error;
    }
  }

  stop(): void {
    if (this.animationFrame !== null) this.deps.cancelFrame(this.animationFrame);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.landmarker?.close();
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }
    this.clearState();
  }

  private detect = (timestampMs: number): void => {
    if (this.state !== 'active' || !this.video || !this.landmarker) return;
    if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      const result = this.landmarker.detectForVideo(this.video, timestampMs);
      const hands: TrackedHand[] = result.landmarks.slice(0, 2).flatMap((landmarks, index) => {
        const category = result.handedness[index]?.[0];
        if (!category?.categoryName) return [];
        return [{
          handedness: normalizeHandedness(category.categoryName),
          score: category.score ?? 0,
          landmarks: landmarks.map(({ x, y, z }) => ({ x, y, z })),
        }];
      });
      this.onFrame?.({ hands, timestampMs });
    }
    this.animationFrame = this.deps.requestFrame(this.detect);
  };

  private clearState(): void {
    this.stream = null;
    this.landmarker = null;
    this.video = null;
    this.onFrame = null;
    this.animationFrame = null;
    this.lastVideoTime = -1;
    this.state = 'idle';
  }
}
