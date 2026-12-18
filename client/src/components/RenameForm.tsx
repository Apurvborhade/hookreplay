import { useId, useState, type FormEvent } from 'react';
import type { Endpoint } from '../api/endpoints';
import { useUpdateEndpoint } from '../hooks/useEndpoints';

export default function RenameForm({ endpoint }: { endpoint: Endpoint }) {
  const id = useId();
  const update = useUpdateEndpoint(endpoint.id);
  const [name, setName] = useState(endpoint.name);
  const [nameError, setNameError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a name.');
      return;
    }
    setNameError(null);
    update.mutate({ name: trimmed });
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-name`}>Name</label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={100}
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
      <button type="submit" disabled={update.isPending}>
        {update.isPending ? 'Saving…' : 'Rename'}
      </button>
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
