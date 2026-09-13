import { expect, it, vi } from 'vitest';
import { HandTracker, normalizeHandedness } from './handTracking';

it('swaps MediaPipe labels because the raw webcam frame is not mirrored', () => {
  expect(normalizeHandedness('Left')).toBe('right');
  expect(normalizeHandedness('Right')).toBe('left');
});

it('requests a two-hand webcam only after start and cleans it up', async () => {
  const stop = vi.fn();
  const cancelFrame = vi.fn();
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] } as unknown as MediaStream);
  const landmarker = { detectForVideo: vi.fn(() => ({ landmarks: [], handedness: [] })), close: vi.fn() };
  const tracker = new HandTracker({
    getUserMedia,
    createLandmarker: vi.fn().mockResolvedValue(landmarker),
    requestFrame: vi.fn(() => 9),
    cancelFrame,
  });
  const video = document.createElement('video');
  video.play = vi.fn().mockResolvedValue(undefined);
  video.pause = vi.fn();

  expect(getUserMedia).not.toHaveBeenCalled();
  await tracker.start(video, vi.fn());
  tracker.stop();

  expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
  expect(stop).toHaveBeenCalledOnce();
  expect(cancelFrame).toHaveBeenCalledWith(9);
  expect(landmarker.close).toHaveBeenCalledOnce();
  expect(tracker.state).toBe('idle');
});
