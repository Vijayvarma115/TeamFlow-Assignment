import { useMemo, useState } from 'react';
import { useTasks } from '../hooks/queries.js';
import { LoadingState, ErrorState, EmptyState } from '../components/States.jsx';

const STATUS_LABEL = { TODO: 'To Do', IN_PROGRESS: 'In Progress', IN_REVIEW: 'In Review', DONE: 'Done' };
const STATUS_ORDER = { TODO: 0, IN_PROGRESS: 1, IN_REVIEW: 2, DONE: 3 };
const PRIORITY_ORDER = { LOW: 0, MEDIUM: 1, HIGH: 2, URGENT: 3 };
const SORTABLE_FIELDS = {
  title: { label: 'Title' },
  status: { label: 'Status' },
  priority: { label: 'Priority' },
  assignee: { label: 'Assignee' },
  dueDate: { label: 'Due' },
  createdAt: { label: 'Created' },
};

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString() : '—';
}

function compareValues(left, right, direction) {
  const leftMissing = left == null;
  const rightMissing = right == null;
  if (leftMissing || rightMissing) {
    if (leftMissing && rightMissing) return 0;
    return leftMissing ? 1 : -1;
  }
  let result = 0;
  if (typeof left === 'string' && typeof right === 'string') {
    result = left.localeCompare(right, undefined, { sensitivity: 'base' });
  } else {
    result = left < right ? -1 : left > right ? 1 : 0;
  }
  return direction === 'desc' ? -result : result;
}

function getSortValue(task, field) {
  switch (field) {
    case 'title':     return task.title || '';
    case 'status':    return STATUS_ORDER[task.status] ?? Number.MAX_SAFE_INTEGER;
    case 'priority':  return PRIORITY_ORDER[task.priority] ?? Number.MAX_SAFE_INTEGER;
    case 'assignee':  return task.assignee?.name || null;
    case 'dueDate':   return task.dueDate ? new Date(task.dueDate).getTime() : null;
    case 'createdAt': return task.createdAt ? new Date(task.createdAt).getTime() : null;
    default:          return null;
  }
}

export default function ListView({ projectId, filters, onOpenTask }) {
  const { data, isLoading, isError, refetch } = useTasks(projectId, filters);
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');

  const sortedItems = useMemo(() => {
    const items = data?.items || [];
    if (!sortField) return items;
    return [...items].sort((a, b) =>
      compareValues(getSortValue(a, sortField), getSortValue(b, sortField), sortDirection)
    );
  }, [data?.items, sortField, sortDirection]);

  function handleSort(field) {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }

  if (isLoading) return <LoadingState label="Loading tasks…" />;
  if (isError) return <ErrorState onRetry={refetch} />;
  if (!sortedItems.length) {
    return <EmptyState title="No tasks yet" description="Tasks created for this project will show up here." />;
  }

  return (
    <div className="space-y-3">
      {/* Sort controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-text-muted">Sort by</span>
          <select
            className="rounded-md border border-border bg-surface px-2 py-1.5"
            value={sortField || ''}
            onChange={(e) => { setSortField(e.target.value || null); setSortDirection('asc'); }}
          >
            <option value="">Default</option>
            {Object.entries(SORTABLE_FIELDS).map(([field, cfg]) => (
              <option key={field} value={field}>{cfg.label}</option>
            ))}
          </select>
        </label>
        {sortField && (
          <button
            type="button"
            onClick={() => setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
            className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-alt"
          >
            {sortDirection === 'asc' ? 'Ascending' : 'Descending'}
          </button>
        )}
      </div>

      {/* Mobile card stack */}
      <div className="md:hidden flex flex-col gap-2">
        {sortedItems.map((task) => (
          <article key={task.id} className="rounded-md border border-border bg-surface p-3 text-sm">
            <button type="button" onClick={() => onOpenTask(task)} className="w-full text-left font-medium underline-offset-2 hover:underline">
              {task.title}
            </button>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-text-muted">Status</dt><dd>{STATUS_LABEL[task.status]}</dd></div>
              <div><dt className="text-text-muted">Priority</dt><dd>{task.priority}</dd></div>
              <div><dt className="text-text-muted">Assignee</dt><dd>{task.assignee?.name || '—'}</dd></div>
              <div><dt className="text-text-muted">Due</dt><dd>{formatDate(task.dueDate)}</dd></div>
            </dl>
          </article>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-[44rem] w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-text-muted">
              {Object.entries(SORTABLE_FIELDS).map(([field, cfg]) => {
                const active = sortField === field;
                return (
                  <th key={field} scope="col" className="py-2 pr-4 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort(field)}
                      className="flex items-center gap-1 text-left hover:text-text"
                      aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      <span>{cfg.label}</span>
                      {active && <span className="text-xs uppercase tracking-wide text-text-muted">{sortDirection}</span>}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((task) => (
              <tr key={task.id} className="border-b border-border last:border-b-0 hover:bg-surface-alt">
                <td className="py-2 pr-4">
                  <button type="button" onClick={() => onOpenTask(task)} className="text-left underline-offset-2 hover:underline">
                    {task.title}
                  </button>
                </td>
                <td className="py-2 pr-4">{STATUS_LABEL[task.status]}</td>
                <td className="py-2 pr-4">{task.priority}</td>
                <td className="py-2 pr-4">{task.assignee?.name || '—'}</td>
                <td className="py-2 pr-4">{formatDate(task.dueDate)}</td>
                <td className="py-2 pr-4">{formatDate(task.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
