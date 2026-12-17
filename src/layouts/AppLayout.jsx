
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Wrench,
  Wallet,
  BriefcaseBusiness,
  CheckSquare,
  NotebookPen,
  GraduationCap
} from 'lucide-react';

import '../styles/navigation.css';

const navigation = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Everyday Tools', path: '/tools', icon: Wrench },
  { name: 'Money Tracker', path: '/finance', icon: Wallet },
  { name: 'Business', path: '/business', icon: BriefcaseBusiness },
  { name: 'Tasks', path: '/tasks', icon: CheckSquare },
  { name: 'Notes', path: '/notes', icon: NotebookPen },
  { name: 'Study', path: '/study', icon: GraduationCap }
];

export default function AppLayout({ children }) {
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="brand">
          SCANTY <span>HUB</span>
        </div>

        <nav className="navigation">
          {navigation.map(({ name, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'active' : ''}`
              }
            >
              <Icon size={19} />
              <span>{name}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          Your everyday digital workspace.
        </div>
      </aside>

      <main className="app-main">
        <div className="app-content">
          {children}
        </div>
      </main>
    </div>
  );
}
