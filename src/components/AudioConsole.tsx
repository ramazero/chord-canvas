import { useEffect, useRef, useState } from 'react';
import type { CorrectionFrame } from '../audio/pitchCorrection';
import { KEYS, type KeyName } from '../music/musicTheory';
import type { SessionStatus } from '../session/usePerformanceSession';

interface AudioConsoleProps {
  status: SessionStatus;
  microphone: 'idle' | 'active' | 'error';
  keyName: KeyName;
  chordVolume: number;
  correctionStrength: number;
  mix: number;
  monitoring: boolean;
  pitch: CorrectionFrame | null;
  onKeyChange(key: KeyName): void;
  onChordVolumeChange(value: number): void;
  onCorrectionStrengthChange(value: number): void;
  onMixChange(value: number): void;
  onMonitorChange(enabled: boolean): { needsHeadphones: boolean };
  onConfirmHeadphones(): void;
}

interface SliderProps {
  label: string;
  value: number;
  accent: 'warm' | 'cool';
  onChange(value: number): void;
}

function Slider({ label, value, accent, onChange }: SliderProps) {
  const percent = Math.round(value * 100);
  return (
    <label className={`slider-control slider-control--${accent}`}>
      <span>{label}<output>{percent}%</output></span>
      <input
        type="range"
        min="0"
        max="100"
        value={percent}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
    </label>
  );
}

export function AudioConsole(props: AudioConsoleProps) {
  const [showHeadphones, setShowHeadphones] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showHeadphones) return;
    confirmRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowHeadphones(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showHeadphones]);

  const requestMonitoring = () => {
    if (props.monitoring) {
      props.onMonitorChange(false);
      return;
    }
    const result = props.onMonitorChange(true);
    if (result.needsHeadphones) setShowHeadphones(true);
  };

  const confirmMonitoring = () => {
    props.onConfirmHeadphones();
    props.onMonitorChange(true);
    setShowHeadphones(false);
  };

  const cents = props.pitch ? `${props.pitch.cents < 0 ? '−' : '+'}${Math.abs(Math.round(props.pitch.cents))}¢` : '—';
  const pitchOffset = props.pitch ? Math.max(-48, Math.min(48, props.pitch.cents / 2)) : 0;

  return (
    <section className="audio-console" aria-label="Audio console">
      <header className="console-header">
        <div>
          <p className="eyebrow">PERFORMANCE CONTROL</p>
          <h2>One key. Two instruments.</h2>
        </div>
        <label className="key-control">
          <span>Musical key</span>
          <select value={props.keyName} onChange={(event) => props.onKeyChange(event.target.value as KeyName)}>
            {KEYS.map((key) => <option key={key} value={key}>{key} major</option>)}
          </select>
        </label>
      </header>

      <div className="console-body">
        <div className="control-bank">
          <p className="bank-label"><span className="hand-dot" />Chords</p>
          <Slider label="Chord volume" value={props.chordVolume} accent="warm" onChange={props.onChordVolumeChange} />
          <p className="control-note">Pinch a fingertip to your thumb. Open to release.</p>
        </div>

        <div className="pitch-monitor" aria-live="polite">
          <div className="pitch-labels">
            <span>Detected</span>
            <span>Target</span>
          </div>
          {props.pitch ? (
            <div className="pitch-reading">
              <strong className="pitch-detected">{props.pitch.detectedNote}</strong>
              <div className="pitch-path" aria-hidden="true">
                <i style={{ transform: `translateX(${pitchOffset}px)` }} />
                <span />
              </div>
              <strong className="pitch-target">{props.pitch.targetNote}</strong>
              <small>{cents}</small>
            </div>
          ) : (
            <div className="pitch-idle"><span>—</span><p>Sing to see your pitch</p><span>—</span></div>
          )}
        </div>

        <div className="control-bank control-bank--voice">
          <div className="voice-heading">
            <p className="bank-label"><span className="hand-dot" />Voice</p>
            <button
              type="button"
              role="switch"
              aria-checked={props.monitoring}
              aria-label="Monitor corrected voice"
              className="monitor-switch"
              disabled={props.microphone !== 'active' || props.status !== 'active'}
              onClick={requestMonitoring}
            >
              <span /> {props.monitoring ? 'Monitor on' : 'Monitor off'}
            </button>
          </div>
          <Slider label="Natural correction" value={props.correctionStrength} accent="cool" onChange={props.onCorrectionStrengthChange} />
          <Slider label="Corrected voice mix" value={props.mix} accent="cool" onChange={props.onMixChange} />
        </div>
      </div>

      {showHeadphones && (
        <div className="dialog-backdrop" role="presentation">
          <div className="headphone-dialog" role="dialog" aria-modal="true" aria-labelledby="headphone-title">
            <span className="headphone-icon" aria-hidden="true">⌁</span>
            <p className="eyebrow">BEFORE MONITORING</p>
            <h2 id="headphone-title">Use headphones</h2>
            <p>Live microphone playback can create loud feedback through speakers. Put on headphones before enabling your corrected voice.</p>
            <div className="dialog-actions">
              <button type="button" className="button-secondary" onClick={() => setShowHeadphones(false)}>Cancel</button>
              <button ref={confirmRef} type="button" className="start-button" onClick={confirmMonitoring}>I'm wearing headphones</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
