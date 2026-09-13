import { expect, it, vi } from 'vitest';
import { ChordSynth } from './chordSynth';

it('releases the previous left-hand voice before replacing it', () => {
  const firstRelease = vi.fn();
  const secondRelease = vi.fn();
  const voiceFactory = vi
    .fn()
    .mockReturnValueOnce({ release: firstRelease })
    .mockReturnValueOnce({ release: secondRelease });
  const synth = new ChordSynth(
    { currentTime: 0 } as AudioContext,
    {} as AudioNode,
    voiceFactory,
  );

  synth.attack('left', [72, 76, 79]);
  synth.attack('left', [74, 77, 81]);

  expect(voiceFactory).toHaveBeenCalledTimes(2);
  expect(firstRelease).toHaveBeenCalledOnce();
  expect(secondRelease).not.toHaveBeenCalled();
});

it('can sustain and release one voice per hand', () => {
  const releases = [vi.fn(), vi.fn()];
  const voiceFactory = vi.fn()
    .mockReturnValueOnce({ release: releases[0] })
    .mockReturnValueOnce({ release: releases[1] });
  const synth = new ChordSynth({ currentTime: 0 } as AudioContext, {} as AudioNode, voiceFactory);
  synth.attack('left', [72, 76, 79]);
  synth.attack('right', [79, 83, 86]);
  synth.releaseAll();
  expect(releases[0]).toHaveBeenCalledOnce();
  expect(releases[1]).toHaveBeenCalledOnce();
});
