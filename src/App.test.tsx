import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

describe('App startup', () => {
  it('does not request media before Start is pressed', () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<App />);

    expect(screen.getByRole('button', { name: /start camera \+ mic/i })).toBeVisible();
    expect(screen.getByText(/processed locally/i)).toBeVisible();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
