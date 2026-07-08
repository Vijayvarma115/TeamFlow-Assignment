import { useTasks, useUpdateTask } from '../hooks/queries.js';
import { LoadingState, ErrorState, EmptyState } from '../components/States.jsx';
import TaskCard from '../components/TaskCard.jsx';
import { useToastStore } from '../components/Toast.jsx';

const COLUMNS = [
  { status: 'TODO', label: 'To Do' },
  { status: 'IN_PROGRESS', label: 'In Progress' },
  { status: 'IN_REVIEW', label: 'In Review' },
  { status: 'DONE', label: 'Done' },
];

export default function KanbanView({ projectId, filters, onOpenTask }) {
  const { data, isLoading, isError, refetch } = useTasks(projectId, filters);
  const updateTask = useUpdateTask(projectId);
  const pushToast = useToastStore((s) => s.push);

  if (isLoading) return <LoadingState label="Loading board…" />;
  if (isError) return <ErrorState onRetry={refetch} />;
  if (!data?.items?.length) {
    return <EmptyState title="No tasks yet" description="Tasks created for this project will show up here." />;
  }

  function handleDrop(status, e) {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/task-id');
    const version = Number(e.dataTransfer.getData('text/task-version'));
    const task = data.items.find((t) => t.id === taskId);
    if (!task || task.status === status) return;

    updateTask.mutate(
      { taskId, input: { status, version } },
      {
        onSuccess: (result) => {
          for (const warning of result.warnings || []) {
            pushToast({ variant: 'warning', message: warning.message });
          }
        },
        onError: (err) => {
          if (err.status === 409) {
            pushToast({ variant: 'error', message: 'This task changed elsewhere — refreshing.' });
            refetch();
          } else {
            pushToast({ variant: 'error', message: err.message });
          }
        },
      }
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {COLUMNS.map((col) => {
        const columnTasks = data.items.filter((t) => t.status === col.status);
        return (
          <div
            key={col.status}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDrop(col.status, e)}
            className="flex flex-col gap-2 rounded-lg bg-surface-alt p-3"
          >
            <h2 className="flex items-center justify-between text-sm font-semibold">
              {col.label}
              <span className="text-text-muted">{columnTasks.length}</span>
            </h2>
            <div className="flex flex-col gap-2 min-h-[4rem]">
              {columnTasks.length === 0 && <p className="text-xs text-text-muted">No tasks</p>}
              {columnTasks.map((task) => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/task-id', task.id);
                    e.dataTransfer.setData('text/task-version', String(task.version));
                  }}
                >
                  <TaskCard task={task} onOpen={onOpenTask} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
