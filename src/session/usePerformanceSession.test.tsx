import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePerformanceSession } from './usePerformanceSession';
import type { VisionFrame } from '../vision/handTracking';

function makeDeps(options: { cameraFails?: boolean; microphoneFails?: boolean } = {}) {
  let visionFrame: ((frame: VisionFrame) => void) | undefined;
  const tracker = {
    start: options.cameraFails
      ? vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
      : vi.fn(async (_video: HTMLVideoElement, callback: (frame: VisionFrame) => void) => { visionFrame = callback; }),
    stop: vi.fn(),
  };
  const gesture = {
    update: vi.fn(() => [{ type: 'start' as const, hand: 'left' as const, finger: 'index' as const }]),
    reset: vi.fn(() => []),
  };
  const audio = {
    start: options.microphoneFails
      ? vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
      : vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    attackChord: vi.fn(),
    releaseChord: vi.fn(),
    setKey: vi.fn(),
    setChordVolume: vi.fn(),
    setCorrection: vi.fn(),
    setMonitoring: vi.fn(),
    onPitchFrame: null,
  };
  return { tracker, gesture, audio, getVisionFrame: () => visionFrame };
}

it('routes a left index start to the tonic and releases resources on stop', async () => {
  const deps = makeDeps();
  const { result } = renderHook(() => usePerformanceSession(deps));
  const video = document.createElement('video');

  await act(async () => result.current.start(video));
  act(() => deps.getVisionFrame()?.({ hands: [], timestampMs: 10 }));

  expect(deps.audio.attackChord).toHaveBeenCalledWith('left', [72, 76, 79]);
  expect(result.current.activeByHand.left).toBe('left-index');

  await act(async () => result.current.stop());
  expect(deps.tracker.stop).toHaveBeenCalledOnce();
  expect(deps.audio.stop).toHaveBeenCalledOnce();
  expect(result.current.status).toBe('idle');
});

it('keeps microphone controls active after camera permission is denied', async () => {
  const deps = makeDeps({ cameraFails: true });
  const { result } = renderHook(() => usePerformanceSession(deps));
  await act(async () => result.current.start(document.createElement('video')));
  expect(result.current.status).toBe('active');
  expect(result.current.capabilities).toEqual({ camera: 'error', microphone: 'active' });
  expect(result.current.error?.capability).toBe('camera');
});

it('keeps gesture controls active after microphone permission is denied', async () => {
  const deps = makeDeps({ microphoneFails: true });
  const { result } = renderHook(() => usePerformanceSession(deps));
  await act(async () => result.current.start(document.createElement('video')));
  expect(result.current.status).toBe('active');
  expect(result.current.capabilities).toEqual({ camera: 'active', microphone: 'error' });
});

it('gates voice monitoring behind headphone confirmation', () => {
  const { result } = renderHook(() => usePerformanceSession(makeDeps()));
  act(() => expect(result.current.setMonitoring(true)).toEqual({ needsHeadphones: true }));
  act(() => result.current.confirmHeadphones());
  act(() => expect(result.current.setMonitoring(true)).toEqual({ needsHeadphones: false }));
  expect(result.current.monitoring).toBe(true);
});
