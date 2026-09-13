import { expect, it, vi } from 'vitest';
import { AudioEngine } from './audioEngine';

it('starts only after an explicit call and stops every microphone track', async () => {
  const stop = vi.fn();
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] } as unknown as MediaStream);
  const context = { currentTime: 0, resume: vi.fn(), close: vi.fn() } as unknown as AudioContext;
  const engine = new AudioEngine({ getUserMedia, createContext: () => context });

  expect(getUserMedia).not.toHaveBeenCalled();
  await engine.start();
  expect(engine.state).toBe('active');
  await engine.stop();

  expect(stop).toHaveBeenCalledOnce();
  expect(context.close).toHaveBeenCalledOnce();
  expect(engine.state).toBe('idle');
});

it('clamps correction settings before storing them', () => {
  const engine = new AudioEngine();
  engine.setCorrection(2, -1);
  expect(engine.settings).toMatchObject({ correctionStrength: 1, mix: 0 });
});
