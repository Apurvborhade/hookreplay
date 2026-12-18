export default function EndpointStatus({ isActive }: { isActive: boolean }) {
  return (
    <span className={`status ${isActive ? 'status--active' : 'status--paused'}`}>
      {isActive ? 'Active' : 'Paused'}
    </span>
  );
}
