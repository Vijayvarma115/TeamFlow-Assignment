const PRIORITY_COLOR = {
  LOW: 'bg-gray-200 text-gray-700',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700',
};

export default function TaskCard({ task, onOpen, draggable, onDragStart }) {
  const hasUnresolvedBlockers = task.blockedByRelations?.some((r) => r.task?.status !== 'DONE');

  return (
    <button
      type="button"
      draggable={draggable ?? false}
      onDragStart={onDragStart}
      onClick={() => onOpen(task)}
      className="flex w-full flex-col gap-1.5 rounded-md border border-border bg-surface p-3 text-left text-sm shadow-sm hover:border-accent"
    >
      <span className="font-medium">
        {task.title}
        <span className="ml-2 text-xs text-text-muted">#{task.shortId}</span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${PRIORITY_COLOR[task.priority]}`}>{task.priority}</span>
        {task.assignee && <span className="text-xs text-text-muted">{task.assignee.name}</span>}
        {hasUnresolvedBlockers && (
          <span className="rounded bg-yellow-100 px-1.5 py-0.5 text-[11px] text-yellow-800" title="Has unresolved blocking dependencies">
            ⚠ blocked
          </span>
        )}
      </span>
      {task.dueDate && <span className="text-xs text-text-muted">Due {new Date(task.dueDate).toLocaleDateString()}</span>}
    </button>
  );
}
