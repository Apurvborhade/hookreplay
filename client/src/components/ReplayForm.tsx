import { useId, useState, type FormEvent } from 'react';
import { useReplayEvent } from '../hooks/useDeliveries';
import { targetUrlError } from '../utils/targetUrl';

export default function ReplayForm({ eventId }: { eventId: string }) {
  const id = useId();
  const replay = useReplayEvent(eventId);
  const [targetUrl, setTargetUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = targetUrl.trim();
    const error = trimmed ? targetUrlError(trimmed) : 'Enter the URL to send this webhook to.';
    setUrlError(error);
    if (!error) replay.mutate(trimmed);
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-url`}>Target URL</label>
        <input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          placeholder="https://example.com/webhooks"
          value={targetUrl}
          onChange={(event) => setTargetUrl(event.target.value)}
          aria-invalid={urlError ? true : undefined}
          aria-describedby={urlError ? `${id}-url-error` : undefined}
        />
        {urlError && (
          <p id={`${id}-url-error`} className="field-error">
            {urlError}
          </p>
        )}
      </div>
      <button type="submit" className="button-primary" disabled={replay.isPending}>
        {replay.isPending ? 'Replaying…' : 'Replay'}
      </button>
      {replay.error && (
        <p className="form-error" role="alert">
          {replay.error.message}
        </p>
      )}
    </form>
  );
}
