import { useMemo, useState } from 'react';
import { useTasks } from '../hooks/queries.js';
import { LoadingState, ErrorState, EmptyState } from '../components/States.jsx';

export default function CalendarView({ projectId, filters, onOpenTask }) {
  const { data, isLoading, isError, refetch } = useTasks(projectId, filters);
  const [cursor, setCursor] = useState(() => new Date());

  const days = useMemo(() => buildMonthGrid(cursor), [cursor]);
  const tasksByDay = useMemo(() => {
    const map = new Map();
    for (const task of data?.items || []) {
      if (!task.dueDate) continue;
      const key = new Date(task.dueDate).toDateString();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    }
    return map;
  }, [data]);

  if (isLoading) return <LoadingState label="Loading calendar…" />;
  if (isError) return <ErrorState onRetry={refetch} />;
  if (!data?.items?.length) {
    return <EmptyState title="No tasks yet" description="Tasks with a due date will appear on the calendar." />;
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          className="rounded-md border border-border px-2 py-1 text-sm hover:bg-surface-alt"
          onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
        >
          ← Prev
        </button>
        <h2 className="text-sm font-semibold">{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button
          type="button"
          className="rounded-md border border-border px-2 py-1 text-sm hover:bg-surface-alt"
          onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
        >
          Next →
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="p-1 text-center font-medium text-text-muted">
            {d}
          </div>
        ))}
        {days.map((day, i) => {
          const dayTasks = day ? tasksByDay.get(day.toDateString()) || [] : [];
          return (
            <div key={i} className="min-h-[5rem] rounded-md border border-border bg-surface p-1">
              {day && <div className="text-[11px] text-text-muted">{day.getDate()}</div>}
              <div className="flex flex-col gap-0.5">
                {dayTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onOpenTask(task)}
                    className="truncate rounded bg-surface-alt px-1 py-0.5 text-left text-[11px] hover:bg-accent hover:text-white"
                    title={task.title}
                  >
                    {task.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildMonthGrid(cursor) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = firstDay.getDay();
  const cells = Array.from({ length: leadingBlanks }, () => null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
