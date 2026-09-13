import { useRef } from 'react';
import { AudioConsole } from './components/AudioConsole';
import { ChordDeck } from './components/ChordDeck';
import { PerformanceView } from './components/PerformanceView';
import { StatusBanner } from './components/StatusBanner';
import { usePerformanceSession } from './session/usePerformanceSession';

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const session = usePerformanceSession();

  const toggleSession = async () => {
    if (session.status === 'active') {
      await session.stop();
    } else if (videoRef.current) {
      await session.start(videoRef.current);
    }
  };

  const retry = async () => {
    await session.stop();
    if (videoRef.current) await session.start(videoRef.current);
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a href="#stage" className="brand" aria-label="Chord Canvas home">
          <span className="brand-mark">CC</span>
          <span>Chord Canvas</span>
        </a>
        <div className="session-state" data-state={session.status}>
          <span className="status-light" />
          {session.status === 'active' ? 'Live session' : session.status}
        </div>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow">TWO HANDS / ONE VOICE / YOUR KEY</p>
          <h1>Shape chords.<span>Tune the air.</span></h1>
        </div>
        <div className="hero-action">
          <p className="privacy">Your camera and microphone are processed locally. Nothing is recorded.</p>
          <button
            className="start-button"
            type="button"
            onClick={toggleSession}
            disabled={session.status === 'starting' || session.status === 'stopping'}
          >
            {session.status === 'active' ? 'Stop session' : session.status === 'starting' ? 'Opening devices…' : 'Start camera + mic'}
          </button>
        </div>
      </section>

      <StatusBanner error={session.error} onRetry={retry} />

      <div className="performance-grid" id="stage">
        <PerformanceView
          videoRef={videoRef}
          hands={session.hands}
          camera={session.capabilities.camera}
          active={session.activeByHand}
        />
        <ChordDeck chords={session.chords} active={session.activeByHand} />
      </div>

      <AudioConsole
        status={session.status}
        microphone={session.capabilities.microphone}
        keyName={session.keyName}
        chordVolume={session.chordVolume}
        correctionStrength={session.correctionStrength}
        mix={session.mix}
        monitoring={session.monitoring}
        pitch={session.pitch}
        onKeyChange={session.setKeyName}
        onChordVolumeChange={session.setChordVolume}
        onCorrectionStrengthChange={session.setCorrectionStrength}
        onMixChange={session.setMix}
        onMonitorChange={session.setMonitoring}
        onConfirmHeadphones={session.confirmHeadphones}
      />

      <footer className="app-footer">
        <span>LOCAL SIGNAL PATH</span>
        <p>Camera → gestures → chords &nbsp;·&nbsp; Microphone → pitch → gentle correction</p>
        <span>HEADPHONES RECOMMENDED</span>
      </footer>
    </main>
  );
}
