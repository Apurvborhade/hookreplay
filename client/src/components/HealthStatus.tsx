import { useQuery } from '@tanstack/react-query';
import { getHealth, type Health } from '../api/health';
import type { ApiError } from '../api/client';

export default function HealthStatus() {
  const { data, error, isPending, isFetching, refetch } = useQuery<Health, ApiError | Error>({
    queryKey: ['health'],
    queryFn: getHealth,
    retry: false,
  });

  if (isPending) {
    return (
      <section className="health" role="status" aria-live="polite">
        Checking server…
      </section>
    );
  }

  if (error) {
    return (
      <section className="health health--bad" role="alert">
        <strong>Server: unreachable.</strong> {error.message}
        <br />
        <button type="button" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? 'Checking…' : 'Try again'}
        </button>
      </section>
    );
  }

  const dbUp = data.db === 'up';
  return (
    <section
      className={`health ${dbUp ? 'health--ok' : 'health--bad'}`}
      role="status"
      aria-live="polite"
    >
      <strong>Server: OK</strong> · Database: {dbUp ? 'up' : 'down'}
      {!dbUp && (
        <>
          <br />
          Check MONGODB_URI and Atlas Network Access, then restart the server.
        </>
      )}
    </section>
  );
}
