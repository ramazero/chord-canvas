import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { StatusBanner } from './StatusBanner';

it('offers retry for a recoverable microphone error', () => {
  render(
    <StatusBanner
      error={{ capability: 'microphone', message: 'Microphone permission was denied.', recoverable: true }}
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getByRole('button', { name: /retry microphone/i })).toBeVisible();
  expect(screen.getByText(/hand chords are still available/i)).toBeVisible();
});
