import { Link, useParams } from 'react-router';
import BackLink from '../components/BackLink';
import DeliveryList from '../components/DeliveryList';
import EventBody from '../components/EventBody';
import ReplayForm from '../components/ReplayForm';
import { useEvent } from '../hooks/useEvents';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatDateTime, formatSize } from '../utils/format';

export default function EventDetailsPage() {
  const { id = '' } = useParams();
  const { data: event, error, isPending, isFetching, refetch } = useEvent(id);
  usePageTitle(event ? `${event.method} webhook` : 'Webhook');

  if (isPending) return <p role="status">Loading webhook…</p>;

  if (error) {
    if (error.status === 404 || error.status === 400) {
      return (
        <>
          <h1>Webhook not found</h1>
          <p>
            Webhooks are deleted after 7 days, or with their endpoint.{' '}
            <Link to="/">Back to your endpoints</Link>
          </p>
        </>
      );
    }
    return (
      <div className="form-error" role="alert">
        <p>Could not load this webhook: {error.message}</p>
        <button type="button" onClick={() => refetch()} disabled={isFetching}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <BackLink to={`/endpoints/${event.endpointId}`}>Back to endpoint</BackLink>
      <div className="page-header">
        <h1>{event.method} webhook</h1>
        <dl className="facts">
          <div>
            <dt>Received</dt>
            <dd>
              <time dateTime={event.receivedAt}>{formatDateTime(event.receivedAt)}</time>
            </dd>
          </div>
          <div>
            <dt>Content type</dt>
            <dd>{event.contentType ?? 'Not sent'}</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>{formatSize(event.size)}</dd>
          </div>
          <div>
            <dt>Query</dt>
            <dd>{event.query ? <code>{event.query}</code> : 'None'}</dd>
          </div>
          <div>
            <dt>Deleted on</dt>
            <dd>
              <time dateTime={event.expiresAt}>{formatDateTime(event.expiresAt)}</time>
            </dd>
          </div>
        </dl>
      </div>

      <div className="columns">
        <section className="stack" aria-labelledby="body-heading">
          <h2 id="body-heading">Body</h2>
          <EventBody key={event.id} event={event} />
        </section>
        <div className="side stack replay">
          <section className="stack" aria-labelledby="replay-heading">
            <h2 id="replay-heading">Replay</h2>
            <ReplayForm key={event.id} eventId={event.id} />
          </section>
          <section className="stack" aria-labelledby="replays-heading">
            <h2 id="replays-heading">Recent replays</h2>
            <DeliveryList eventId={event.id} />
          </section>
        </div>
        <section className="stack" aria-labelledby="headers-heading">
          <h2 id="headers-heading">Headers</h2>
          <table className="headers-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {/* Names can repeat, so the position is the only unique key. The list never changes. */}
              {event.headers.map((header, index) => (
                <tr key={index}>
                  <th scope="row">{header.name}</th>
                  <td>{header.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
