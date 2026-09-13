import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { buildChordDeck } from '../music/musicTheory';
import { ChordDeck } from './ChordDeck';

it('labels eight gestures and marks the active chord', () => {
  render(<ChordDeck chords={buildChordDeck('C')} active={{ left: 'left-index', right: null }} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(8);
  expect(screen.getByText('C').closest('li')).toHaveAttribute('data-active', 'true');
  expect(screen.getByText('Bdim')).toBeVisible();
  expect(screen.getAllByText('Pinky', { selector: '.finger-name' })).toHaveLength(2);
});
