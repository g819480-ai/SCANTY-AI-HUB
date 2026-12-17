
import AppLayout from '../layouts/AppLayout.jsx';

export default function Dashboard() {
  return (
    <AppLayout>
      <header className="app-header">
        <div>
          <h1 className="page-title">Welcome to SCANTY HUB</h1>
          <p className="page-subtitle">
            Your everyday digital workspace.
          </p>
        </div>
      </header>

      <section className="dashboard-welcome">
        <h2>Everything in one place.</h2>
        <p>
          Manage your money, business, tasks, notes and everyday tools
          from one workspace.
        </p>
      </section>
    </AppLayout>
  );
}
