import type { SessionError } from '../session/usePerformanceSession';

interface StatusBannerProps {
  error: SessionError | null;
  onRetry(): void;
}

export function StatusBanner({ error, onRetry }: StatusBannerProps) {
  if (!error) return null;
  const preserved = error.capability === 'microphone'
    ? 'Hand chords are still available.'
    : error.capability === 'camera'
      ? 'Voice pitch correction is still available.'
      : 'Allow access to at least one device to begin.';
  return (
    <aside className="status-banner" role="alert">
      <span className="status-banner__mark" aria-hidden="true">!</span>
      <div><strong>{error.capability} needs attention</strong><p>{error.message} {preserved}</p></div>
      {error.recoverable && (
        <button type="button" onClick={onRetry}>Retry {error.capability}</button>
      )}
    </aside>
  );
}
