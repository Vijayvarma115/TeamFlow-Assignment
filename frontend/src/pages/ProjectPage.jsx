import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useProject, useCreateTask, useProjectViewPreference, useArchiveProject } from '../hooks/queries.js';
import { useAuthStore } from '../store/authStore.js';
import TopNav from '../components/TopNav.jsx';
import TaskDetailModal from '../components/TaskDetailModal.jsx';
import KanbanView from '../views/KanbanView.jsx';
import ListView from '../views/ListView.jsx';
import CalendarView from '../views/CalendarView.jsx';
import { api } from '../lib/apiClient.js';
import { useToastStore } from '../components/Toast.jsx';

const VIEWS = { kanban: KanbanView, list: ListView, calendar: CalendarView };

export default function ProjectPage() {
  const { projectId } = useParams();
  const { data: project } = useProject(projectId);
  const { viewMode, setViewMode } = useProjectViewPreference(projectId);
  const user = useAuthStore((s) => s.user);
  const [openTaskId, setOpenTaskId] = useState(null);
  const [filters, setFilters] = useState({});
  const [newTitle, setNewTitle] = useState('');
  const createTask = useCreateTask(projectId);
  const pushToast = useToastStore((s) => s.push);

  const isAdmin = user?.role === 'ADMIN' || project?.members?.some((m) => m.userId === user?.id && ['OWNER', 'ADMIN'].includes(m.projectRole));
  const archiveProject = useArchiveProject(projectId);

  const ActiveView = VIEWS[viewMode];

  async function handleExport() {
    try {
      const query = new URLSearchParams(filters).toString();
      const blob = await api.get(`/projects/${projectId}/tasks/export${query ? `?${query}` : ''}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tasks-export.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast({ variant: 'error', message: err.message });
    }
  }

  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold">{project?.name}</h1>
            {project?.status === 'ARCHIVED' && <p className="text-xs text-yellow-700">This project is archived — read-only.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/projects/${projectId}/rcas`} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-alt">
              RCAs
            </Link>
            <Link to={`/projects/${projectId}/dashboard`} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-alt">
              Dashboard
            </Link>
            <button type="button" onClick={handleExport} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-alt">
              Export CSV
            </button>
            {isAdmin && project?.status !== 'ARCHIVED' && (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Archive this project? It will become read-only.')) return;
                  archiveProject.mutate(undefined, {
                    onSuccess: () => pushToast({ message: 'Project archived.' }),
                    onError: (err) => pushToast({ variant: 'error', message: err.message }),
                  });
                }}
                className="rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
              >
                Archive
              </button>
            )}
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="View" className="flex gap-1 rounded-md border border-border p-0.5">
            {Object.keys(VIEWS).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={viewMode === v}
                onClick={() => setViewMode(v)}
                className={`rounded px-3 py-1 text-sm capitalize ${viewMode === v ? 'bg-accent text-white' : 'hover:bg-surface-alt'}`}
              >
                {v}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by status"
            className="rounded-md border border-border bg-surface px-2 py-1.5 text-sm"
            value={filters.status || ''}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value || undefined }))}
          >
            <option value="">All statuses</option>
            {['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'].map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && project?.status !== 'ARCHIVED' && (
          <form
            className="mb-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              createTask.mutate({ title: newTitle }, { onSuccess: () => setNewTitle('') });
            }}
          >
            <label className="sr-only" htmlFor="new-task-title">
              New task title
            </label>
            <input
              id="new-task-title"
              className="flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm"
              placeholder="New task title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <button type="submit" className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white sm:shrink-0">
              Add task
            </button>
          </form>
        )}

        <ActiveView projectId={projectId} filters={filters} onOpenTask={(task) => setOpenTaskId(task.id)} />
      </main>

      {openTaskId && <TaskDetailModal taskId={openTaskId} projectId={projectId} onClose={() => setOpenTaskId(null)} />}
    </div>
  );
}
