
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Wallet,
  CheckCircle2,
  NotebookPen,
  GraduationCap,
  Wrench,
  BriefcaseBusiness,
  Plus,
  Clock3,
  TrendingUp,
  CalendarDays
} from 'lucide-react';

const STORAGE = {
  finance: 'scanty-hub-finance',
  tasks: 'scanty-hub-tasks',
  notes: 'scanty-hub-notes',
  study: 'scanty-hub-study'
};

function readItems(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

const money = value =>
  new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
    minimumFractionDigits: 2
  }).format(value);

const shortcuts = [
  { title: 'Everyday Tools', description: 'Calculators and useful utilities', path: '/tools', icon: Wrench, tone: 'violet' },
  { title: 'Money Tracker', description: 'Manage income and expenses', path: '/finance', icon: Wallet, tone: 'green' },
  { title: 'Business', description: 'Create and print invoices', path: '/business', icon: BriefcaseBusiness, tone: 'orange' },
  { title: 'Tasks', description: 'Organise your work', path: '/tasks', icon: CheckCircle2, tone: 'blue' },
  { title: 'Notes', description: 'Capture ideas and information', path: '/notes', icon: NotebookPen, tone: 'pink' },
  { title: 'Study', description: 'Practise with flashcards', path: '/study', icon: GraduationCap, tone: 'teal' }
];

export default function Dashboard() {
  const data = useMemo(() => ({
    finance: readItems(STORAGE.finance),
    tasks: readItems(STORAGE.tasks),
    notes: readItems(STORAGE.notes),
    cards: readItems(STORAGE.study)
  }), []);

  const income = data.finance
    .filter(item => item.type === 'income')
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const expenses = data.finance
    .filter(item => item.type === 'expense')
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const completed = data.tasks.filter(task => task.completed).length;
  const pending = data.tasks.length - completed;

  const activity = [
    ...data.finance.map(item => ({
      id: `finance-${item.id}`,
      title: item.description || 'Transaction',
      detail: `${item.type === 'income' ? 'Income added' : 'Expense recorded'} · ${money(Number(item.amount) || 0)}`,
      date: item.date,
      icon: Wallet,
      tone: item.type === 'income' ? 'green' : 'orange'
    })),
    ...data.notes.map(item => ({
      id: `note-${item.id}`,
      title: item.title || 'Untitled note',
      detail: 'Note updated',
      date: item.updatedAt,
      icon: NotebookPen,
      tone: 'pink'
    }))
  ]
    .filter(item => item.date && !Number.isNaN(new Date(item.date).getTime()))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 5);

  const hour = new Date().getHours();
  const greeting = hour < 12
    ? 'Good morning'
    : hour < 17
      ? 'Good afternoon'
      : 'Good evening';

  return (
    <section className="dashboard-page">
      <header className="dashboard-top">
        <div>
          <span className="dashboard-eyebrow">YOUR PERSONAL WORKSPACE</span>
          <h1 className="page-title">{greeting}.</h1>
          <p className="page-subtitle">A clear view of what matters today.</p>
        </div>

        <div className="dashboard-date">
          <CalendarDays size={17} />
          <span>
            {new Date().toLocaleDateString('en-GH', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })}
          </span>
        </div>
      </header>

      <section className="dashboard-hero">
        <div className="dashboard-hero-copy">
          <span className="dashboard-hero-label">SCANTY HUB</span>
          <h2>Everything you need.<br />All in one place.</h2>
          <p>
            Keep your plans, finances, ideas and learning
            organised from one simple workspace.
          </p>
          <Link className="dashboard-hero-link" to="/tools">
            Explore your tools <ArrowUpRight size={17} />
          </Link>
        </div>

        <div className="dashboard-hero-mark" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-core">S<span>.</span></div>
        </div>
      </section>

      <div className="dashboard-section-heading">
        <div>
          <h2>Your overview</h2>
          <p>Live totals from information saved on this device.</p>
        </div>
      </div>

      <div className="dashboard-stats">
        <article className="dashboard-stat">
          <div className="dashboard-stat-icon green"><TrendingUp size={19} /></div>
          <span>Total income</span>
          <strong>{money(income)}</strong>
          <small>All recorded income</small>
        </article>

        <article className="dashboard-stat">
          <div className="dashboard-stat-icon orange"><Wallet size={19} /></div>
          <span>Total expenses</span>
          <strong>{money(expenses)}</strong>
          <small>All recorded expenses</small>
        </article>

        <article className="dashboard-stat">
          <div className="dashboard-stat-icon blue"><CheckCircle2 size={19} /></div>
          <span>Pending tasks</span>
          <strong>{pending}</strong>
          <small>{completed} completed so far</small>
        </article>

        <article className="dashboard-stat">
          <div className="dashboard-stat-icon pink"><NotebookPen size={19} /></div>
          <span>Your notes</span>
          <strong>{data.notes.length}</strong>
          <small>{data.cards.length} study flashcards saved</small>
        </article>
      </div>

      <section className="dashboard-balance-row">
        <div>
          <span>TRACKED MONEY BALANCE</span>
          <strong>{money(income - expenses)}</strong>
          <small>Income minus expenses · GHS</small>
        </div>
        <Link to="/finance">
          Open money tracker <ArrowUpRight size={16} />
        </Link>
      </section>

      <div className="dashboard-content-grid">
        <section className="dashboard-panel">
          <div className="dashboard-section-heading">
            <div>
              <h2>Quick access</h2>
              <p>Jump back into your workspace.</p>
            </div>
          </div>

          <div className="dashboard-shortcuts">
            {shortcuts.map(({ title, description, path, icon: Icon, tone }) => (
              <Link to={path} className="dashboard-shortcut" key={path}>
                <span className={`dashboard-shortcut-icon ${tone}`}>
                  <Icon size={19} />
                </span>
                <span className="dashboard-shortcut-text">
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <ArrowUpRight className="dashboard-shortcut-arrow" size={17} />
              </Link>
            ))}
          </div>
        </section>

        <aside className="dashboard-panel dashboard-activity-panel">
          <div className="dashboard-section-heading">
            <div>
              <h2>Recent activity</h2>
              <p>Your latest saved updates.</p>
            </div>
            <Clock3 size={18} />
          </div>

          {activity.length ? (
            <div className="dashboard-activity-list">
              {activity.map(item => {
                const Icon = item.icon;

                return (
                  <div className="dashboard-activity" key={item.id}>
                    <span className={`dashboard-activity-icon ${item.tone}`}>
                      <Icon size={16} />
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                      <time>
                        {new Date(item.date).toLocaleDateString('en-GH', {
                          day: 'numeric',
                          month: 'short'
                        })}
                      </time>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="dashboard-empty">
              <Clock3 size={25} />
              <strong>Your activity will appear here</strong>
              <p>Add a transaction or save a note to get started.</p>
              <Link to="/notes"><Plus size={15} /> Create your first note</Link>
            </div>
          )}
        </aside>
      </div>

      <footer className="dashboard-footer">
        <span>Small steps make meaningful progress.</span>
        <span>SCANTY HUB · Your everyday workspace</span>
      </footer>
    </section>
  );
}
