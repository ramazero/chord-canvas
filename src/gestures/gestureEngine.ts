import type { Finger, Hand } from '../music/musicTheory';

export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export interface TrackedHand {
  handedness: Hand;
  score: number;
  landmarks: Landmark[];
}

export type GestureEvent =
  | { type: 'start'; hand: Hand; finger: Finger }
  | { type: 'change'; hand: Hand; finger: Finger; previousFinger: Finger }
  | { type: 'release'; hand: Hand; finger: Finger };

export interface GestureOptions {
  closeRatio?: number;
  openRatio?: number;
  stableFrames?: number;
  lostGraceMs?: number;
  minScore?: number;
}

interface HandState {
  active: Finger | null;
  candidate: Finger | null;
  candidateFrames: number;
  openFrames: number;
  lastSeenMs: number | null;
}

const TIP_INDEX: Record<Finger, number> = { index: 8, middle: 12, ring: 16, little: 20 };
const FINGERS: Finger[] = ['index', 'middle', 'ring', 'little'];

function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export class GestureEngine {
  private readonly closeRatio: number;
  private readonly openRatio: number;
  private readonly stableFrames: number;
  private readonly lostGraceMs: number;
  private readonly minScore: number;
  private readonly state: Record<Hand, HandState> = {
    left: this.emptyState(),
    right: this.emptyState(),
  };

  constructor(options: GestureOptions = {}) {
    this.closeRatio = options.closeRatio ?? 0.38;
    this.openRatio = options.openRatio ?? 0.5;
    this.stableFrames = options.stableFrames ?? 2;
    this.lostGraceMs = options.lostGraceMs ?? 120;
    this.minScore = options.minScore ?? 0.65;
  }

  update(hands: TrackedHand[], nowMs: number): GestureEvent[] {
    const events: GestureEvent[] = [];
    const validHands = new Map<Hand, TrackedHand>();

    for (const hand of hands) {
      if (hand.score >= this.minScore && hand.landmarks.length >= 21) {
        const existing = validHands.get(hand.handedness);
        if (!existing || existing.score < hand.score) validHands.set(hand.handedness, hand);
      }
    }

    for (const handedness of ['left', 'right'] as const) {
      const tracked = validHands.get(handedness);
      if (tracked) {
        this.state[handedness].lastSeenMs = nowMs;
        this.updateVisibleHand(handedness, tracked, events);
      } else {
        this.updateMissingHand(handedness, nowMs, events);
      }
    }

    return events;
  }

  reset(): GestureEvent[] {
    const events: GestureEvent[] = [];
    for (const hand of ['left', 'right'] as const) {
      const active = this.state[hand].active;
      if (active) events.push({ type: 'release', hand, finger: active });
      this.state[hand] = this.emptyState();
    }
    return events;
  }

  private updateVisibleHand(hand: Hand, tracked: TrackedHand, events: GestureEvent[]): void {
    const state = this.state[hand];
    const palmSize = Math.max(distance(tracked.landmarks[0], tracked.landmarks[9]), 0.0001);
    const ratios = FINGERS.map((finger) => ({
      finger,
      ratio: distance(tracked.landmarks[4], tracked.landmarks[TIP_INDEX[finger]]) / palmSize,
    }));
    const closest = ratios.reduce((best, current) => current.ratio < best.ratio ? current : best);
    const activeRatio = state.active ? ratios.find(({ finger }) => finger === state.active)!.ratio : Number.POSITIVE_INFINITY;

    if (state.active && closest.finger === state.active && activeRatio < this.openRatio) {
      state.candidate = null;
      state.candidateFrames = 0;
      state.openFrames = 0;
      return;
    }

    if (closest.ratio <= this.closeRatio && closest.finger !== state.active) {
      if (state.candidate === closest.finger) state.candidateFrames += 1;
      else {
        state.candidate = closest.finger;
        state.candidateFrames = 1;
      }
      state.openFrames = 0;

      if (state.candidateFrames >= this.stableFrames) {
        const previous = state.active;
        state.active = closest.finger;
        state.candidate = null;
        state.candidateFrames = 0;
        if (previous) events.push({ type: 'change', hand, finger: closest.finger, previousFinger: previous });
        else events.push({ type: 'start', hand, finger: closest.finger });
      }
      return;
    }

    state.candidate = null;
    state.candidateFrames = 0;
    if (state.active && activeRatio >= this.openRatio) {
      state.openFrames += 1;
      if (state.openFrames >= this.stableFrames) {
        events.push({ type: 'release', hand, finger: state.active });
        state.active = null;
        state.openFrames = 0;
      }
    } else {
      state.openFrames = 0;
    }
  }

  private updateMissingHand(hand: Hand, nowMs: number, events: GestureEvent[]): void {
    const state = this.state[hand];
    if (state.active && state.lastSeenMs !== null && nowMs - state.lastSeenMs > this.lostGraceMs) {
      events.push({ type: 'release', hand, finger: state.active });
      this.state[hand] = this.emptyState();
    }
  }

  private emptyState(): HandState {
    return { active: null, candidate: null, candidateFrames: 0, openFrames: 0, lastSeenMs: null };
  }
}
