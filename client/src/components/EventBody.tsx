import { useState } from 'react';
import type { WebhookEvent } from '../api/events';
import { formatJson, formatSize } from '../utils/format';
import CopyButton from './CopyButton';

export default function EventBody({ event }: { event: WebhookEvent }) {
  const [showFormatted, setShowFormatted] = useState(false);

  if (event.size === 0) return <p>This webhook had no body.</p>;

  if (event.bodyText === null) {
    return (
      <>
        <p>
          This body is not text ({formatSize(event.size)}), so it is shown as Base64. The original
          bytes are saved.
        </p>
        <pre className="code-block" tabIndex={0} aria-label="Body as Base64">
          {event.bodyBase64}
        </pre>
        <CopyButton text={event.bodyBase64} label="Copy Base64" />
      </>
    );
  }

  const formatted = formatJson(event.bodyText);
  return (
    <>
      {formatted !== null && (
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={showFormatted}
            onChange={(e) => setShowFormatted(e.target.checked)}
          />
          Format JSON for reading
        </label>
      )}
      {/* React escapes this text, so HTML inside a webhook is shown and never run. */}
      <pre className="code-block" tabIndex={0} aria-label="Body">
        {showFormatted && formatted !== null ? formatted : event.bodyText}
      </pre>
      <CopyButton text={event.bodyText} label="Copy original body" />
    </>
  );
}
