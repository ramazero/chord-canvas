import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { AudioConsole } from './AudioConsole';

function props() {
  return {
    status: 'active' as const,
    microphone: 'active' as const,
    keyName: 'C' as const,
    chordVolume: 0.65,
    correctionStrength: 0.45,
    mix: 0.7,
    monitoring: false,
    pitch: null,
    onKeyChange: vi.fn(),
    onChordVolumeChange: vi.fn(),
    onCorrectionStrengthChange: vi.fn(),
    onMixChange: vi.fn(),
    onMonitorChange: vi.fn().mockReturnValue({ needsHeadphones: true }),
    onConfirmHeadphones: vi.fn(),
  };
}

it('asks for headphone confirmation before enabling voice monitoring', async () => {
  const inputs = props();
  render(<AudioConsole {...inputs} />);
  await userEvent.click(screen.getByRole('switch', { name: /monitor corrected voice/i }));
  expect(screen.getByRole('dialog', { name: /use headphones/i })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: /i'm wearing headphones/i }));
  expect(inputs.onConfirmHeadphones).toHaveBeenCalledOnce();
  expect(inputs.onMonitorChange).toHaveBeenLastCalledWith(true);
});

it('shows detected and target notes for voiced input', () => {
  render(<AudioConsole {...props()} pitch={{ voiced: true, detectedNote: 'G4', targetNote: 'G4', frequency: 392, targetFrequency: 392, cents: -8, ratio: 1 }} />);
  expect(screen.getByText('G4', { selector: '.pitch-detected' })).toBeVisible();
  expect(screen.getByText('−8¢')).toBeVisible();
});
