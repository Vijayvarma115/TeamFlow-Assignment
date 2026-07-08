import { useState, useRef, useEffect } from 'react';
import { useNotifications, useMarkNotificationRead } from '../hooks/queries.js';

const LABELS = {
  TASK_ASSIGNED: 'You were assigned a task',
  TASK_STATUS_CHANGED: 'A task status changed',
  RCA_SUBMITTED: 'An RCA needs your review',
  RCA_REVIEW_DECISION: 'Your RCA received a review',
  RCA_CANCELLED: 'An RCA review was cancelled',
  MENTION: 'You were mentioned',
};

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useNotifications();
  const markRead = useMarkNotificationRead();
  const ref = useRef(null);

  useEffect(() => {
    function onClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const unreadCount = data?.items?.filter((n) => !n.read).length || 0;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface-alt"
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-md border border-border bg-surface shadow-lg">
          <div className="max-h-96 overflow-y-auto">
            {isLoading && <p className="p-4 text-sm text-text-muted">Loading…</p>}
            {!isLoading && (data?.items?.length ?? 0) === 0 && (
              <p className="p-4 text-sm text-text-muted">No notifications yet.</p>
            )}
            {data?.items?.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => markRead.mutate(n.id)}
                className={`flex w-full flex-col gap-1 border-b border-border px-4 py-3 text-left text-sm last:border-b-0 hover:bg-surface-alt ${
                  n.read ? 'opacity-60' : ''
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="rounded bg-surface-alt px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-text-muted">
                    {n.channel}
                  </span>
                  <span className="font-medium">{LABELS[n.type] || n.type}</span>
                </span>
                <span className="text-xs text-text-muted">
                  {n.deliveryStatus === 'FAILED' ? '⚠ delivery failed' : new Date(n.createdAt).toLocaleString()}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
