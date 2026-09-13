import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PerformanceView } from './PerformanceView';

it('shows actionable camera guidance when camera access failed', () => {
  render(
    <PerformanceView
      videoRef={createRef<HTMLVideoElement>()}
      hands={[]}
      camera="error"
      active={{ left: null, right: null }}
    />,
  );
  expect(screen.getByText(/camera unavailable/i)).toBeVisible();
  expect(screen.getByText(/browser site settings/i)).toBeVisible();
});

it('shows the consent-ready stage before startup', () => {
  render(
    <PerformanceView
      videoRef={createRef<HTMLVideoElement>()}
      hands={[]}
      camera="idle"
      active={{ left: null, right: null }}
    />,
  );
  expect(screen.getByText(/your hands become the keyboard/i)).toBeVisible();
});
