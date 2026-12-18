import { Link, useNavigate, useParams } from 'react-router';
import type { Endpoint } from '../api/endpoints';
import EndpointStatus from '../components/EndpointStatus';
import EndpointUrl from '../components/EndpointUrl';
import EventList from '../components/EventList';
import ForwardingForm from '../components/ForwardingForm';
import RenameForm from '../components/RenameForm';
import { useDeleteEndpoint, useEndpoint, useUpdateEndpoint } from '../hooks/useEndpoints';
import { usePageTitle } from '../hooks/usePageTitle';

function PauseButton({ endpoint }: { endpoint: Endpoint }) {
  const update = useUpdateEndpoint(endpoint.id);
  return (
    <>
      <button
        type="button"
        onClick={() => update.mutate({ isActive: !endpoint.isActive })}
        disabled={update.isPending}
      >
        {endpoint.isActive ? 'Pause endpoint' : 'Resume endpoint'}
      </button>
      {update.error && (
        <p className="form-error" role="alert">
          {update.error.message}
        </p>
      )}
    </>
  );
}

function DeleteButton({ endpoint }: { endpoint: Endpoint }) {
  const remove = useDeleteEndpoint(endpoint.id);
  const navigate = useNavigate();

  function handleDelete() {
    const confirmed = window.confirm(
      `Delete endpoint "${endpoint.name}"? Its URL will stop working and its saved webhooks will be deleted. This cannot be undone.`,
    );
    if (!confirmed) return;
    remove.mutate(undefined, { onSuccess: () => navigate('/', { replace: true }) });
  }

  return (
    <>
      <button
        type="button"
        className="button-danger"
        onClick={handleDelete}
        disabled={remove.isPending}
      >
        {remove.isPending ? 'Deleting…' : 'Delete endpoint'}
      </button>
      {remove.error && (
        <p className="form-error" role="alert">
          {remove.error.message}
        </p>
      )}
    </>
  );
}

export default function EndpointDetailsPage() {
  const { id = '' } = useParams();
  const { data: endpoint, error, isPending, isFetching, refetch } = useEndpoint(id);
  usePageTitle(endpoint?.name ?? 'Endpoint');

  if (isPending) return <p role="status">Loading endpoint…</p>;

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return (
        <>
          <h1>Endpoint not found</h1>
          <p>
            It may have been deleted. <Link to="/">Back to your endpoints</Link>
          </p>
        </>
      );
    }
    return (
      <div className="form-error" role="alert">
        <p>Could not load this endpoint: {error.message}</p>
        <button type="button" onClick={() => refetch()} disabled={isFetching}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <p>
        <Link to="/">← All endpoints</Link>
      </p>
      <div className="endpoint-card-header">
        <h1>{endpoint.name}</h1>
        <EndpointStatus isActive={endpoint.isActive} />
      </div>
      <EndpointUrl url={endpoint.url} name={endpoint.name} />

      <EventList endpoint={endpoint} />

      <section className="section" aria-labelledby="status-heading">
        <h2 id="status-heading" className="section-title">
          Status
        </h2>
        <p>
          {endpoint.isActive
            ? 'Accepting webhooks.'
            : 'Paused. Webhooks sent to this URL are rejected.'}
        </p>
        <PauseButton endpoint={endpoint} />
      </section>

      <section className="section" aria-labelledby="rename-heading">
        <h2 id="rename-heading" className="section-title">
          Rename
        </h2>
        <RenameForm key={endpoint.name} endpoint={endpoint} />
      </section>

      <section className="section" aria-labelledby="forwarding-heading">
        <h2 id="forwarding-heading" className="section-title">
          Auto-forward
        </h2>
        <ForwardingForm endpoint={endpoint} />
      </section>

      <section className="section" aria-labelledby="delete-heading">
        <h2 id="delete-heading" className="section-title">
          Delete
        </h2>
        <DeleteButton endpoint={endpoint} />
      </section>
    </>
  );
}
