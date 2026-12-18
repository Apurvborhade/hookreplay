import { useId } from 'react';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

/** Days are YYYY-MM-DD; an empty string means "no filter". */
export type FilterValues = { method: string; from: string; to: string };

type Props = {
  values: FilterValues;
  onChange: (changes: Partial<FilterValues>) => void;
  onClear: () => void;
};

export default function EventFilterForm({ values, onChange, onClear }: Props) {
  const id = useId();
  const hasFilters = Boolean(values.method || values.from || values.to);

  return (
    <div className="event-filters" role="group" aria-label="Filter webhooks">
      <div className="field">
        <label htmlFor={`${id}-method`}>Method</label>
        <select
          id={`${id}-method`}
          value={values.method}
          onChange={(event) => onChange({ method: event.target.value })}
        >
          <option value="">All</option>
          {METHODS.map((method) => (
            <option key={method}>{method}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-from`}>From</label>
        <input
          id={`${id}-from`}
          type="date"
          value={values.from}
          max={values.to || undefined}
          onChange={(event) => onChange({ from: event.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor={`${id}-to`}>To</label>
        <input
          id={`${id}-to`}
          type="date"
          value={values.to}
          min={values.from || undefined}
          onChange={(event) => onChange({ to: event.target.value })}
        />
      </div>
      <button type="button" onClick={onClear} disabled={!hasFilters}>
        Clear filters
      </button>
    </div>
  );
}
