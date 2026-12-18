import type { Attempt, Delivery } from '../api/deliveries';
import { useDeliveries } from '../hooks/useDeliveries';
import { formatDateTime } from '../utils/format';

const STATUS_LABELS: Record<Delivery['status'], string> = {
  pending: 'Waiting',
  processing: 'Sending',
  succeeded: 'Succeeded',
  failed: 'Failed',
};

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
              <span className={`status status--${delivery.status}`}>
                {STATUS_LABELS[delivery.status]}
              </span>
              <time dateTime={delivery.createdAt}>{formatDateTime(delivery.createdAt)}</time>
            </div>
            <span className="delivery-target">{delivery.targetUrl}</span>
            {delivery.attempts.map((attempt) => (
              <AttemptResult key={attempt.number} attempt={attempt} />
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}
