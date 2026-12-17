
import { Routes, Route, Navigate } from 'react-router-dom';

import Dashboard from './pages/Dashboard.jsx';
import Tools from './pages/Tools.jsx';
import Finance from './pages/Finance.jsx';
import Business from './pages/Business.jsx';
import Tasks from './pages/Tasks.jsx';
import Notes from './pages/Notes.jsx';
import Study from './pages/Study.jsx';

import './styles/app.css';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/tools" element={<Tools />} />
      <Route path="/finance" element={<Finance />} />
      <Route path="/business" element={<Business />} />
      <Route path="/tasks" element={<Tasks />} />
      <Route path="/notes" element={<Notes />} />
      <Route path="/study" element={<Study />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
