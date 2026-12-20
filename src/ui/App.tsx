import { SessionList } from './components/SessionList';

export default function App() {
  return (
    <main>
      <h1>Meerkat</h1>
      <p className="tagline">Keeps watch over your Claude Code sessions.</p>
      <SessionList />
    </main>
  );
}
