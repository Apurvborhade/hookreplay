import { useId, useState, type FormEvent } from 'react';
import type { Endpoint } from '../api/endpoints';
import { useUpdateEndpoint } from '../hooks/useEndpoints';

const URL_MAX_LENGTH = 2048;

// Mirrors the server rule; the server still checks, this just gives a faster message.
function forwardUrlError(value: string, required: boolean): string | null {
  if (!value) return required ? 'Enter a forward URL to turn on auto-forward.' : null;
  if (value.length > URL_MAX_LENGTH) return 'Use a shorter URL.';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'Enter a full URL starting with http:// or https://.';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'Only http:// and https:// URLs are allowed.';
  }
  if (url.username || url.password) return 'Remove the username or password from the URL.';
  return null;
}

export default function ForwardingForm({ endpoint }: { endpoint: Endpoint }) {
  const id = useId();
  const update = useUpdateEndpoint(endpoint.id);
  const [autoForward, setAutoForward] = useState(endpoint.autoForward);
  const [forwardUrl, setForwardUrl] = useState(endpoint.forwardUrl ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = forwardUrl.trim();
    const error = forwardUrlError(trimmed, autoForward);
    setUrlError(error);
    if (error) return;
    update.mutate({ autoForward, forwardUrl: trimmed || null });
  }

  return (
    <form className="stacked-form" onSubmit={handleSubmit} noValidate>
      <div className="checkbox-field">
        <input
          id={`${id}-auto`}
          type="checkbox"
          checked={autoForward}
          onChange={(event) => setAutoForward(event.target.checked)}
        />
        <label htmlFor={`${id}-auto`}>Forward new webhooks automatically</label>
      </div>
      <div className="field">
        <label htmlFor={`${id}-url`}>Forward URL</label>
        <input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          placeholder="https://example.com/webhooks"
          value={forwardUrl}
          onChange={(event) => setForwardUrl(event.target.value)}
          aria-invalid={urlError ? true : undefined}
          aria-describedby={urlError ? `${id}-url-error` : `${id}-url-hint`}
        />
        {urlError ? (
          <p id={`${id}-url-error`} className="field-error">
            {urlError}
          </p>
        ) : (
          <p id={`${id}-url-hint`} className="field-hint">
            Saved now. Automatic forwarding is not switched on yet.
          </p>
        )}
      </div>
      <div>
        <button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save forwarding'}
        </button>
      </div>
      {update.error && (
        <p className="form-error" role="alert">
          {update.error.message}
        </p>
      )}
      {update.isSuccess && (
        <p className="form-success" role="status">
          Saved.
        </p>
      )}
    </form>
  );
}
