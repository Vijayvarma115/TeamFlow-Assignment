import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useRcas, useCreateRca } from '../hooks/queries.js';
import { useAuthStore } from '../store/authStore.js';
import { LoadingState, ErrorState, EmptyState } from '../components/States.jsx';
import TopNav from '../components/TopNav.jsx';

const STATUS_COLOR = {
  DRAFT: 'bg-gray-200 text-gray-700',
  IN_REVIEW: 'bg-blue-100 text-blue-700',
  CHANGES_REQUESTED: 'bg-orange-100 text-orange-700',
  CLOSED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
};

export default function RcaListPage() {
  const { projectId } = useParams();
  const { data: rcas, isLoading, isError, refetch } = useRcas(projectId);
  const createRca = useCreateRca(projectId);
  const user = useAuthStore((s) => s.user);
  const [title, setTitle] = useState('');

  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <h1 className="mb-4 text-lg font-semibold">Root Cause Analyses</h1>

        <form
          className="mb-6 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            createRca.mutate({ title }, { onSuccess: () => setTitle('') });
          }}
        >
          <label className="sr-only" htmlFor="new-rca-title">
            New RCA title
          </label>
          <input
            id="new-rca-title"
            className="flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm"
            placeholder="New RCA title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white">
            Start RCA
          </button>
        </form>

        {isLoading && <LoadingState label="Loading RCAs…" />}
        {isError && <ErrorState onRetry={refetch} />}
        {!isLoading && !isError && rcas?.length === 0 && <EmptyState title="No RCAs yet" />}

        <ul className="flex flex-col gap-2">
          {rcas?.map((rca) => (
            <li key={rca.id}>
              <Link
                to={`/rcas/${rca.id}`}
                className="flex items-center justify-between rounded-md border border-border bg-surface px-4 py-3 hover:bg-surface-alt"
              >
                <span>{rca.title}</span>
                <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_COLOR[rca.status]}`}>{rca.status.replace('_', ' ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
