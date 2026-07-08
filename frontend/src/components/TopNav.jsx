import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../store/authStore.js';
import { useProject } from '../hooks/queries.js';
import { useTheme } from '../store/themeStore.js';
import NotificationBell from './NotificationBell.jsx';

export default function TopNav() {
  const { projectId } = useParams();
  const { data: project } = useProject(projectId);
  const { theme, setPersonalOverride, hasPersonalOverride } = useTheme(projectId, project?.defaultTheme);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="border-b border-border bg-surface">
      <div className="flex items-center justify-between px-4 py-2.5">
        <Link to="/projects" className="font-semibold">
          TeamFlow
        </Link>
        {user && (
          <>
            {/* Desktop nav */}
            <div className="hidden items-center gap-3 sm:flex">
              <button
                type="button"
                onClick={() => setPersonalOverride(theme === 'DARK' ? 'LIGHT' : 'DARK')}
                className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface-alt"
                aria-label="Toggle personal theme"
                title={hasPersonalOverride ? 'Personal override active' : "Using project's default theme"}
              >
                {theme === 'DARK' ? '☀️ Light' : '🌙 Dark'}
              </button>
              <NotificationBell />
              <span className="text-sm text-text-muted">{user.name}</span>
              <button
                type="button"
                onClick={() => { logout(); navigate('/login'); }}
                className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface-alt"
              >
                Sign out
              </button>
            </div>
            {/* Mobile: bell always visible + hamburger */}
            <div className="flex items-center gap-2 sm:hidden">
              <NotificationBell />
              <button
                type="button"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface-alt"
              >
                {menuOpen ? '✕' : '☰'}
              </button>
            </div>
          </>
        )}
      </div>
      {/* Mobile dropdown */}
      {menuOpen && user && (
        <div className="flex flex-col gap-2 border-t border-border bg-surface px-4 py-3 sm:hidden">
          <span className="text-sm text-text-muted">{user.name}</span>
          <button
            type="button"
            onClick={() => setPersonalOverride(theme === 'DARK' ? 'LIGHT' : 'DARK')}
            className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface-alt"
            aria-label="Toggle personal theme"
          >
            {theme === 'DARK' ? '☀️ Light mode' : '🌙 Dark mode'}
          </button>
          <button
            type="button"
            onClick={() => { logout(); navigate('/login'); }}
            className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface-alt"
          >
            Sign out
          </button>
        </div>
      )}
    </header>
  );
}
