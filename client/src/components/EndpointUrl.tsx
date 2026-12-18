import CopyButton from './CopyButton';

export default function EndpointUrl({ url, name }: { url: string; name: string }) {
  return (
    <div className="url-row">
      <input
        className="url-field"
        type="text"
        readOnly
        value={url}
        aria-label={`Webhook URL for ${name}`}
        onFocus={(event) => event.target.select()}
      />
      <CopyButton text={url} />
    </div>
  );
}
