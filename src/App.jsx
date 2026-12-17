import './styles/app.css';
import './styles/components.css';
import './styles/global.css';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';

import Dashboard from './pages/Dashboard.jsx';
import Tools from './pages/Tools.jsx';
import Finance from './pages/Finance.jsx';
import Business from './pages/Business.jsx';
import Tasks from './pages/Tasks.jsx';
import Notes from './pages/Notes.jsx';
import Study from './pages/Study.jsx';

function Page({ children }) {
  return (
    <AppLayout>
      {children}
    </AppLayout>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Page><Dashboard /></Page>} />
      <Route path="/tools" element={<Page><Tools /></Page>} />
      <Route path="/finance" element={<Page><Finance /></Page>} />
      <Route path="/business" element={<Page><Business /></Page>} />
      <Route path="/tasks" element={<Page><Tasks /></Page>} />
      <Route path="/notes" element={<Page><Notes /></Page>} />
      <Route path="/study" element={<Page><Study /></Page>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
