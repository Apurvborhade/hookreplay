import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import EndpointStatus from '../components/EndpointStatus';
import EndpointUrl from '../components/EndpointUrl';
import HealthStatus from '../components/HealthStatus';
import { useCreateEndpoint, useEndpoints } from '../hooks/useEndpoints';
import { usePageTitle } from '../hooks/usePageTitle';

const NAME_MAX_LENGTH = 100;

function CreateEndpointForm() {
  const id = useId();
  const create = useCreateEndpoint();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a name.');
      return;
    }
    setNameError(null);
    create.mutate({ name: trimmed }, { onSuccess: () => setName('') });
  }

  return (
    <form className="inline-form" aria-label="New endpoint" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-name`}>Name</label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={NAME_MAX_LENGTH}
          placeholder="Payments"
          onChange={(event) => setName(event.target.value)}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${id}-name-error` : undefined}
        />
        {nameError && (
          <p id={`${id}-name-error`} className="field-error">
            {nameError}
          </p>
        )}
      </div>
      <button type="submit" className="button-primary" disabled={create.isPending}>
        {create.isPending ? 'Creating…' : 'Create endpoint'}
      </button>
      {create.error && (
        <p className="form-error" role="alert">
          {create.error.message}
        </p>
      )}
    </form>
  );
}

function EndpointList() {
  const { data: endpoints, error, isPending, isFetching, refetch } = useEndpoints();

  if (isPending) return <p role="status">Loading endpoints…</p>;

  if (error) {
    return (
      <div className="form-error" role="alert">
        <p>Could not load endpoints: {error.message}</p>
        <button type="button" onClick={() => refetch()} disabled={isFetching}>
          Try again
        </button>
      </div>
    );
  }

  if (endpoints.length === 0) {
    return <p className="empty-state">No endpoints yet. Create one to get a webhook URL.</p>;
  }

  return (
    <ul className="row-list">
      {endpoints.map((endpoint) => (
        <li key={endpoint.id} className="endpoint-row">
          <div className="title-row">
            <h2>
              <Link to={`/endpoints/${endpoint.id}`}>{endpoint.name}</Link>
            </h2>
            <EndpointStatus isActive={endpoint.isActive} />
          </div>
          <EndpointUrl url={endpoint.url} name={endpoint.name} />
        </li>
      ))}
    </ul>
  );
}

export default function EndpointsPage() {
  usePageTitle('Endpoints');
  return (
    <>
      <div className="page-header page-header--split">
        <div>
          <h1>Endpoints</h1>
          <p className="lede">
            Each endpoint has its own webhook URL. Give it to a service, and what it sends is saved
            here.
          </p>
        </div>
        <CreateEndpointForm />
      </div>
      <EndpointList />
      <HealthStatus />
    </>
  );
}
