import { useState } from 'react';

export default function App() {
  const [requested, setRequested] = useState(false);

  return (
    <main className="app-shell">
      <header className="hero">
        <p className="eyebrow">GESTURE INSTRUMENT / LIVE VOICE</p>
        <h1>
          Hold the harmony.
          <span>Sing into the key.</span>
        </h1>
        <p className="privacy">
          Camera and microphone are processed locally in this browser.
        </p>
        <button className="start-button" type="button" onClick={() => setRequested(true)}>
          {requested ? 'Starting…' : 'Start camera + mic'}
        </button>
      </header>
    </main>
  );
}
