import HealthStatus from './components/HealthStatus.jsx';

export default function App() {
  return (
    <main className="page">
      <h1>HookReplay</h1>
      <p>Capture webhooks, inspect them, and replay them until they are accepted.</p>
      <HealthStatus />
    </main>
  );
}
