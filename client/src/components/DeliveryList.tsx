import type { Attempt, Delivery } from '../api/deliveries';
import { useDeliveries } from '../hooks/useDeliveries';
import { formatDateTime } from '../utils/format';

const MAX_ATTEMPTS = 5; // the server's limit

function statusLabel({ status, attemptCount }: Delivery): string {
  switch (status) {
    case 'pending':
      return attemptCount === 0 ? 'Waiting' : 'Retrying';
    case 'processing':
      return 'Sending';
    case 'succeeded':
      return 'Succeeded';
    case 'failed':
      return 'Failed';
  }
}

/** What happens next, or what the list of attempts cannot show. */
function DeliveryNote({ delivery }: { delivery: Delivery }) {
  const { status, attemptCount, attempts, nextAttemptAt } = delivery;
  // An attempt is counted when it starts and recorded when it ends, so a gap means a crash.
  const started = status === 'processing' ? attemptCount - 1 : attemptCount;
  const interrupted = started - attempts.length;
  return (
    <>
      {interrupted > 0 && (
        <p className="attempt-summary">
          {interrupted} {interrupted === 1 ? 'attempt was' : 'attempts were'} interrupted before the
          result was saved. The target may have received it.
        </p>
      )}
      {status === 'pending' && attemptCount > 0 && nextAttemptAt && (
        <p className="attempt-summary">
          Attempt {attemptCount + 1} of {MAX_ATTEMPTS} is due at{' '}
          <time dateTime={nextAttemptAt}>{formatDateTime(nextAttemptAt)}</time>.
        </p>
      )}
    </>
  );
}

function AttemptResult({ attempt }: { attempt: Attempt }) {
  return (
    <div>
      <p className="attempt-summary">
        Attempt {attempt.number}:{' '}
        {attempt.statusCode === null ? attempt.error : `status ${attempt.statusCode}`} (
        {attempt.durationMs} ms)
      </p>
      {attempt.responsePreview && (
        <details>
          <summary>Response (first 4 KB)</summary>
          <pre className="code-block" tabIndex={0} aria-label={`Response ${attempt.number}`}>
            {attempt.responsePreview}
          </pre>
        </details>
      )}
    </div>
  );
}

export default function DeliveryList({ eventId }: { eventId: string }) {
  const { data: deliveries, error, isPending, isFetching, refetch } = useDeliveries(eventId);

  if (isPending) return <p role="status">Loading replays…</p>;

  // A failed background check keeps the replays that are already on screen.
  const errorMessage = error && (
    <div className="form-error" role="alert">
      <p>Could not load replays: {error.message}</p>
      <button type="button" onClick={() => refetch()} disabled={isFetching}>
        Try again
      </button>
    </div>
  );
  if (!deliveries) return errorMessage;
  if (deliveries.length === 0) return <p className="empty-state">Not replayed yet.</p>;

  return (
    <>
      {errorMessage}
      {/* Announces each result to screen readers when it arrives. */}
      <ul className="endpoint-list" aria-live="polite">
        {deliveries.map((delivery) => (
          <li key={delivery.id} className="endpoint-card">
            <div className="endpoint-card-header">
              <span className={`status status--${delivery.status}`}>{statusLabel(delivery)}</span>
              <time dateTime={delivery.createdAt}>{formatDateTime(delivery.createdAt)}</time>
            </div>
            <span className="delivery-target">{delivery.targetUrl}</span>
            {delivery.trigger === 'auto' && (
              <p className="attempt-summary">Forwarded automatically</p>
            )}
            {delivery.attempts.map((attempt) => (
              <AttemptResult key={attempt.number} attempt={attempt} />
            ))}
            <DeliveryNote delivery={delivery} />
          </li>
        ))}
      </ul>
    </>
  );
}
