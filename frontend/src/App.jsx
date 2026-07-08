import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/authStore.js';
import { ToastHost } from './components/Toast.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProjectsListPage from './pages/ProjectsListPage.jsx';
import ProjectPage from './pages/ProjectPage.jsx';
import RcaListPage from './pages/RcaListPage.jsx';
import RcaDetailPage from './pages/RcaDetailPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';

function ProtectedRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/projects" element={<ProtectedRoute><ProjectsListPage /></ProtectedRoute>} />
        <Route path="/projects/:projectId" element={<ProtectedRoute><ProjectPage /></ProtectedRoute>} />
        <Route path="/projects/:projectId/rcas" element={<ProtectedRoute><RcaListPage /></ProtectedRoute>} />
        <Route path="/projects/:projectId/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/rcas/:rcaId" element={<ProtectedRoute><RcaDetailPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Routes>
      <ToastHost />
    </>
  );
}
