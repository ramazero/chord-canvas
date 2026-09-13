import { useEffect, useRef, type RefObject } from 'react';
import type { TrackedHand } from '../gestures/gestureEngine';
import type { Hand } from '../music/musicTheory';

interface PerformanceViewProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  hands: TrackedHand[];
  camera: 'idle' | 'active' | 'error';
  active: Record<Hand, string | null>;
}

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
] as const;
const TIP_BY_NAME: Record<string, number> = { index: 8, middle: 12, ring: 16, little: 20 };

export function PerformanceView({ videoRef, hands, camera, active }: PerformanceViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (camera !== 'active') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const bounds = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(bounds.width * ratio));
    canvas.height = Math.max(1, Math.round(bounds.height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, bounds.width, bounds.height);

    for (const hand of hands) {
      const color = hand.handedness === 'left' ? '#ff896b' : '#64dcdf';
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineCap = 'round';
      context.lineWidth = 2;
      for (const [start, end] of CONNECTIONS) {
        const a = hand.landmarks[start];
        const b = hand.landmarks[end];
        context.beginPath();
        context.moveTo((1 - a.x) * bounds.width, a.y * bounds.height);
        context.lineTo((1 - b.x) * bounds.width, b.y * bounds.height);
        context.stroke();
      }
      for (const point of hand.landmarks) {
        context.beginPath();
        context.arc((1 - point.x) * bounds.width, point.y * bounds.height, 3, 0, Math.PI * 2);
        context.fill();
      }
      const activeFinger = active[hand.handedness]?.split('-')[1];
      const tipIndex = activeFinger ? TIP_BY_NAME[activeFinger] : undefined;
      if (tipIndex !== undefined) {
        const thumb = hand.landmarks[4];
        const tip = hand.landmarks[tipIndex];
        context.lineWidth = 7;
        context.globalAlpha = 0.62;
        context.beginPath();
        context.moveTo((1 - thumb.x) * bounds.width, thumb.y * bounds.height);
        context.lineTo((1 - tip.x) * bounds.width, tip.y * bounds.height);
        context.stroke();
        context.globalAlpha = 1;
      }
    }
  }, [active, camera, hands]);

  return (
    <section className="performance-view" aria-label="Camera performance view">
      <video ref={videoRef} className="camera-feed" muted playsInline aria-label="Mirrored camera feed" />
      <canvas ref={canvasRef} className="hand-overlay" aria-hidden="true" />
      <div className="stage-hud" aria-hidden="true">
        <span>HAND FIELD</span>
        <span>{hands.length}/2 TRACKED</span>
      </div>
      {camera === 'idle' && (
        <div className="stage-empty">
          <span className="gesture-mark" aria-hidden="true">✣</span>
          <strong>Your hands become the keyboard.</strong>
          <p>Start the session, then touch each fingertip to your thumb.</p>
        </div>
      )}
      {camera === 'error' && (
        <div className="stage-empty stage-empty--error">
          <strong>Camera unavailable</strong>
          <p>Allow camera access in browser site settings, then retry.</p>
        </div>
      )}
    </section>
  );
}
