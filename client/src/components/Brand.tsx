import { Link } from 'react-router';

export default function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="/favicon.svg" alt="" width="26" height="26" />
      HookReplay
    </Link>
  );
}
