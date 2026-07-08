import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjects, useCreateProject } from '../hooks/queries.js';
import { useAuthStore } from '../store/authStore.js';
import { LoadingState, ErrorState, EmptyState } from '../components/States.jsx';
import TopNav from '../components/TopNav.jsx';

export default function ProjectsListPage() {
  const { data: projects, isLoading, isError, refetch } = useProjects();
  const user = useAuthStore((s) => s.user);
  const createProject = useCreateProject();
  const [name, setName] = useState('');

  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-lg font-semibold">Your projects</h1>
        </div>

        {user?.role === 'ADMIN' && (
          <form
            className="mb-6 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              createProject.mutate({ name }, { onSuccess: () => setName('') });
            }}
          >
            <label className="sr-only" htmlFor="new-project-name">
              New project name
            </label>
            <input
              id="new-project-name"
              className="flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm"
              placeholder="New project name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white sm:shrink-0">
              Create
            </button>
          </form>
        )}

        {isLoading && <LoadingState label="Loading projects…" />}
        {isError && <ErrorState onRetry={refetch} />}
        {!isLoading && !isError && projects?.length === 0 && (
          <EmptyState title="No projects yet" description="Ask an Admin to create one, or create one above if you are an Admin." />
        )}

        <ul className="flex flex-col gap-2">
          {projects?.map((p) => (
            <li key={p.id}>
              <Link
                to={`/projects/${p.id}`}
                className="flex items-center justify-between rounded-md border border-border bg-surface px-4 py-3 hover:bg-surface-alt"
              >
                <span>{p.name}</span>
                {p.status === 'ARCHIVED' && (
                  <span className="rounded bg-surface-alt px-2 py-0.5 text-xs text-text-muted">Archived</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
