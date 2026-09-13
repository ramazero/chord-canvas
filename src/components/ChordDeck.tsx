import type { ChordDefinition, Hand } from '../music/musicTheory';

interface ChordDeckProps {
  chords: ChordDefinition[];
  active: Record<Hand, string | null>;
}

const FINGER_LABEL = { index: 'Index', middle: 'Middle', ring: 'Ring', little: 'Pinky' } as const;

export function ChordDeck({ chords, active }: ChordDeckProps) {
  return (
    <section className="chord-deck" aria-label="Gesture chord map">
      {(['left', 'right'] as const).map((hand) => (
        <div className={`hand-bank hand-bank--${hand}`} key={hand}>
          <header className="hand-bank__header">
            <span className="hand-dot" aria-hidden="true" />
            <div>
              <p>{hand} hand</p>
              <span>thumb + fingertip</span>
            </div>
          </header>
          <ol className="chord-list">
            {chords.filter((chord) => chord.hand === hand).map((chord, index) => {
              const isActive = active[hand] === chord.id;
              return (
                <li
                  className="chord-card"
                  data-active={isActive}
                  aria-current={isActive ? 'true' : undefined}
                  key={chord.id}
                >
                  <span className="chord-index">0{index + 1}</span>
                  <span className="finger-name">{FINGER_LABEL[chord.finger]}</span>
                  <strong>{chord.symbol}</strong>
                  <span className="chord-degree">{chord.degree}</span>
                  <span className="chord-notes">{chord.notes.join(' · ')}</span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
