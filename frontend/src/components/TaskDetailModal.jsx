import { useState, useEffect } from 'react';
import {
  useTask, useUpdateTask, useComments, useAddComment, useActivity, useAttachments, useUploadAttachment, useAddDependency,
} from '../hooks/queries.js';
import { useAuthStore } from '../store/authStore.js';
import { LoadingState, ErrorState } from './States.jsx';
import { useToastStore } from './Toast.jsx';

export default function TaskDetailModal({ taskId, projectId, onClose }) {
  const { data: task, isLoading, isError, refetch } = useTask(taskId);
  const updateTask = useUpdateTask(projectId);
  const addDependency = useAddDependency(projectId);
  const { data: comments } = useComments('TASK', taskId);
  const addComment = useAddComment('TASK', taskId);
  const { data: activity } = useActivity('TASK', taskId);
  const { data: attachments } = useAttachments('TASK', taskId);
  const uploadAttachment = useUploadAttachment('TASK', taskId);
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);
  const [commentText, setCommentText] = useState('');
  const [relatedTaskId, setRelatedTaskId] = useState('');
  const [tab, setTab] = useState('details');
  const [dueDateInput, setDueDateInput] = useState('');

  // Sync input when task data loads or taskId changes
  useEffect(() => {
    setDueDateInput(task?.dueDate ? task.dueDate.slice(0, 10) : '');
  }, [task?.dueDate, taskId]);

  function saveDueDate() {
    const dueDate = dueDateInput ? new Date(dueDateInput).toISOString() : null;
    updateTask.mutate(
      { taskId, input: { dueDate, version: task.version } },
      {
        onSuccess: (result) => {
          refetch();
          for (const warning of result.warnings || []) pushToast({ variant: 'warning', message: warning.message });
        },
        onError: (err) => pushToast({ variant: 'error', message: err.message }),
      }
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Task details"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold">
            {isLoading ? 'Loading…' : task?.title}
            {task?.shortId && <span className="ml-2 text-xs font-normal text-text-muted">#{task.shortId}</span>}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md px-2 py-1 hover:bg-surface-alt">
            ✕
          </button>
        </div>

        {isLoading && <LoadingState />}
        {isError && <ErrorState onRetry={refetch} />}

        {task && (
          <>
            <nav className="flex gap-1 border-b border-border px-4" role="tablist">
              {['details', 'comments', 'attachments', 'activity'].map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`border-b-2 px-2 py-2 text-sm capitalize ${tab === t ? 'border-accent text-accent' : 'border-transparent text-text-muted'}`}
                >
                  {t}
                </button>
              ))}
            </nav>

            <div className="flex-1 overflow-y-auto p-4">
              {tab === 'details' && (
                <div className="flex flex-col gap-4 text-sm">
                  <p className="text-text-muted">{task.description || 'No description.'}</p>

                  <div>
                    <label className="mb-1 block font-medium" htmlFor="due-date-input">
                      Due Date
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="due-date-input"
                        type="date"
                        className="rounded-md border border-border bg-surface px-2 py-1.5"
                        value={dueDateInput}
                        onChange={(e) => setDueDateInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="rounded-md border border-border px-2 py-1.5 text-sm hover:bg-surface-alt"
                        onClick={saveDueDate}
                      >
                        Save
                      </button>
                      {dueDateInput && (
                        <button
                          type="button"
                          className="rounded-md border border-border px-2 py-1.5 text-sm hover:bg-surface-alt"
                          onClick={() => {
                            setDueDateInput('');
                            updateTask.mutate(
                              { taskId, input: { dueDate: null, version: task.version } },
                              {
                                onSuccess: () => refetch(),
                                onError: (err) => pushToast({ variant: 'error', message: err.message }),
                              }
                            );
                          }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium" htmlFor="status-select">
                      Status
                    </label>
                    <select
                      id="status-select"
                      className="rounded-md border border-border bg-surface px-2 py-1.5"
                      value={task.status}
                      onChange={(e) =>
                        updateTask.mutate(
                          { taskId, input: { status: e.target.value, version: task.version } },
                          {
                            onSuccess: (result) => {
                              refetch();
                              for (const warning of result.warnings || []) pushToast({ variant: 'warning', message: warning.message });
                            },
                            onError: (err) => pushToast({ variant: 'error', message: err.message }),
                          }
                        )
                      }
                    >
                      {['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'].map((s) => (
                        <option key={s} value={s}>
                          {s.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <h3 className="mb-1 font-medium">Blocked by</h3>
                    {task.blockedByRelations?.length ? (
                      <ul className="flex flex-col gap-1">
                        {task.blockedByRelations.map((r) => (
                          <li key={r.id} className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5">
                            <span className={`h-2 w-2 rounded-full ${r.task.status === 'DONE' ? 'bg-green-500' : 'bg-yellow-500'}`} />
                            <span>{r.task.title}</span>
                            <span className="text-xs text-text-muted">({r.task.project?.name})</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-text-muted">No blockers.</p>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-1 font-medium">Blocks</h3>
                    {task.blocksRelations?.length ? (
                      <ul className="flex flex-col gap-1">
                        {task.blocksRelations.map((r) => (
                          <li key={r.id} className="rounded-md border border-border px-2 py-1.5">
                            {r.relatedTask.title} <span className="text-xs text-text-muted">({r.relatedTask.project?.name})</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-text-muted">Doesn't block anything.</p>
                    )}
                    <form
                      className="mt-2 flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!relatedTaskId.trim()) return;
                        addDependency.mutate(
                          { taskId, relatedTaskId: relatedTaskId.trim() },
                          {
                            onSuccess: () => {
                              setRelatedTaskId('');
                              refetch();
                            },
                            onError: (err) => pushToast({ variant: 'error', message: err.message }),
                          }
                        );
                      }}
                    >
                      <label className="sr-only" htmlFor="related-task-id">
                        Related task ID
                      </label>
                      <input
                        id="related-task-id"
                        placeholder="Task ID this one should block (e.g. 101)"
                        className="flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-sm"
                        value={relatedTaskId}
                        onChange={(e) => setRelatedTaskId(e.target.value)}
                      />
                      <button type="submit" className="rounded-md border border-border px-2 py-1.5 text-sm hover:bg-surface-alt">
                        Add
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {tab === 'comments' && (
                <div className="flex flex-col gap-3">
                  {comments?.map((c) => (
                    <div key={c.id} className="rounded-md border border-border p-2 text-sm">
                      <p className="mb-1 font-medium">{c.author.name}</p>
                      <p>{c.content}</p>
                    </div>
                  ))}
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!commentText.trim()) return;
                      addComment.mutate(commentText, { onSuccess: () => setCommentText('') });
                    }}
                  >
                    <label className="sr-only" htmlFor="comment-input">
                      Add a comment
                    </label>
                    <input
                      id="comment-input"
                      className="flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-sm"
                      placeholder="Add a comment — use @[Name](userId) to mention"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                    />
                    <button type="submit" className="rounded-md bg-accent px-3 py-1.5 text-sm text-white">
                      Post
                    </button>
                  </form>
                </div>
              )}

              {tab === 'attachments' && (
                <div className="flex flex-col gap-3">
                  {attachments?.map((a) => (
                    <a
                      key={a.id}
                      href={`/api/attachments/${a.id}/download`}
                      className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-alt"
                    >
                      <span>{a.fileName}</span>
                      <span className="text-text-muted">{Math.round(a.fileSize / 1024)} KB</span>
                    </a>
                  ))}
                  <label className="rounded-md border border-dashed border-border px-3 py-4 text-center text-sm text-text-muted hover:bg-surface-alt">
                    Click to upload a file
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadAttachment.mutate(file, { onError: (err) => pushToast({ variant: 'error', message: err.message }) });
                      }}
                    />
                  </label>
                </div>
              )}

              {tab === 'activity' && (
                <ul className="flex flex-col gap-2 text-sm">
                  {activity?.map((log) => (
                    <li key={log.id} className="border-b border-border pb-2 last:border-b-0">
                      <span className="font-medium">{log.actor.name}</span> {log.action}
                      <span className="ml-2 text-xs text-text-muted">{new Date(log.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                  {!activity?.length && <p className="text-text-muted">No activity yet.</p>}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
