import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  useRca, useUpdateRcaSection, useSubmitRca, useSubmitReview, useReassignReviewer, useCancelRca,
  useProject, useComments, useAddComment, useActivity,
} from '../hooks/queries.js';
import { useAuthStore } from '../store/authStore.js';
import { LoadingState, ErrorState } from '../components/States.jsx';
import { useToastStore } from '../components/Toast.jsx';
import TopNav from '../components/TopNav.jsx';

const SECTION_LABELS = {
  TIMELINE: 'Timeline',
  CONTRIBUTING_FACTORS: 'Contributing Factors',
  CORRECTIVE_ACTIONS: 'Corrective Actions',
  PREVENTIVE_MEASURES: 'Preventive Measures',
};

export default function RcaDetailPage() {
  const { rcaId } = useParams();
  const navigate = useNavigate();
  const { data: rca, isLoading, isError, refetch } = useRca(rcaId);
  const { data: project } = useProject(rca?.projectId);
  const updateSection = useUpdateRcaSection(rcaId);
  const submitRca = useSubmitRca(rcaId);
  const submitReview = useSubmitReview(rcaId);
  const reassign = useReassignReviewer(rcaId);
  const cancelRca = useCancelRca(rcaId, rca?.projectId);
  const { data: comments } = useComments('RCA', rcaId);
  const addComment = useAddComment('RCA', rcaId);
  const { data: activity } = useActivity('RCA', rcaId);
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  const [selectedReviewers, setSelectedReviewers] = useState([]);
  const [reviewComment, setReviewComment] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [commentText, setCommentText] = useState('');

  if (isLoading) return <LoadingState label="Loading RCA…" />;
  if (isError) return <ErrorState onRetry={refetch} />;
  if (!rca) return null;

  const isAuthor = rca.createdBy?.id === user?.id;
  const isEditable = ['DRAFT', 'CHANGES_REQUESTED'].includes(rca.status);
  const currentCycleReviewers = rca.reviewers.filter((r) => r.cycle === rca.reviewCycle);
  const myPendingSlot = currentCycleReviewers.find((r) => r.user.id === user?.id && r.status === 'PENDING');
  const members = project?.members?.filter((m) => m.userId !== rca.createdBy?.id) || [];
  const isAdmin = user?.role === 'ADMIN' || project?.members?.some((m) => m.userId === user?.id && ['OWNER', 'ADMIN'].includes(m.projectRole));

  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <button type="button" onClick={() => navigate(-1)} className="mb-3 text-sm text-accent underline">
          ← Back
        </button>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <h1 className="text-lg font-semibold">{rca.title}</h1>
          <span className="rounded bg-surface-alt px-2 py-0.5 text-xs font-medium">{rca.status.replace('_', ' ')} · cycle {rca.reviewCycle}</span>
        </div>
        {rca.status === 'CANCELLED' && <p className="mb-4 text-sm text-red-600">Cancelled: {rca.cancelReason}</p>}

        <div className="mb-6 flex flex-col gap-4">
          {rca.sections.map((section) => (
            <div key={section.id}>
              <h2 className="mb-1 text-sm font-semibold">{SECTION_LABELS[section.type]}</h2>
              <textarea
                aria-label={SECTION_LABELS[section.type]}
                disabled={!isEditable || !isAuthor}
                className="w-full rounded-md border border-border bg-surface p-2 text-sm disabled:opacity-70"
                rows={3}
                defaultValue={section.content}
                onBlur={(e) => {
                  if (e.target.value !== section.content) {
                    updateSection.mutate({ sectionId: section.id, content: e.target.value });
                  }
                }}
              />
            </div>
          ))}
        </div>

        {isAuthor && isEditable && (
          <div className="mb-6 rounded-md border border-border p-3">
            <h2 className="mb-2 text-sm font-semibold">Submit for review</h2>
            <fieldset className="mb-2 flex flex-col gap-1">
              <legend className="sr-only">Select reviewers</legend>
              {members.map((m) => (
                <label key={m.userId} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedReviewers.includes(m.userId)}
                    onChange={(e) =>
                      setSelectedReviewers((prev) => (e.target.checked ? [...prev, m.userId] : prev.filter((id) => id !== m.userId)))
                    }
                  />
                  {m.user.name}
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              disabled={selectedReviewers.length === 0}
              onClick={() =>
                submitRca.mutate(selectedReviewers, {
                  onSuccess: () => pushToast({ message: 'RCA submitted for review.' }),
                  onError: (err) => pushToast({ variant: 'error', message: err.message }),
                })
              }
              className="rounded-md bg-accent px-3 py-1.5 text-sm text-white disabled:opacity-50"
            >
              Submit
            </button>
          </div>
        )}

        {myPendingSlot && (
          <div className="mb-6 rounded-md border border-border p-3">
            <h2 className="mb-2 text-sm font-semibold">Your review decision</h2>
            <textarea
              aria-label="Review comment"
              className="mb-2 w-full rounded-md border border-border bg-surface p-2 text-sm"
              placeholder="Comment (required)"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => submitReview.mutate({ decision: 'APPROVE', comment: reviewComment })}
                className="rounded-md border border-green-500 px-3 py-1.5 text-sm text-green-700 hover:bg-green-50"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => submitReview.mutate({ decision: 'REJECT', comment: reviewComment })}
                className="rounded-md border border-red-500 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        <div className="mb-6">
          <h2 className="mb-2 text-sm font-semibold">Reviewers (cycle {rca.reviewCycle})</h2>
          <ul className="flex flex-col gap-1">
            {currentCycleReviewers.map((r) => (
              <li key={r.id} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-sm">
                <span>
                  {r.user.name} — <span className="text-text-muted">{r.status}</span>
                </span>
                {isAdmin && r.status === 'PENDING' && (
                  <button
                    type="button"
                    className="text-xs text-accent underline"
                    onClick={() => {
                      const newUserId = window.prompt('New reviewer user ID:');
                      if (newUserId) reassign.mutate({ oldUserId: r.user.id, newUserId });
                    }}
                  >
                    Reassign
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {isAdmin && !['CLOSED', 'CANCELLED'].includes(rca.status) && (
          <div className="mb-6 rounded-md border border-red-200 p-3">
            <h2 className="mb-2 text-sm font-semibold text-red-700">Cancel this RCA</h2>
            <textarea
              aria-label="Cancellation reason"
              className="mb-2 w-full rounded-md border border-border bg-surface p-2 text-sm"
              placeholder="Reason for cancellation"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            <button
              type="button"
              disabled={!cancelReason.trim()}
              onClick={() => cancelRca.mutate(cancelReason)}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            >
              Cancel RCA
            </button>
          </div>
        )}

        <div className="mb-6">
          <h2 className="mb-2 text-sm font-semibold">Comments</h2>
          <div className="mb-2 flex flex-col gap-2">
            {comments?.map((c) => (
              <div key={c.id} className="rounded-md border border-border p-2 text-sm">
                <p className="font-medium">{c.author.name}</p>
                <p>{c.content}</p>
              </div>
            ))}
          </div>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!commentText.trim()) return;
              addComment.mutate(commentText, { onSuccess: () => setCommentText('') });
            }}
          >
            <label className="sr-only" htmlFor="rca-comment">
              Add a comment
            </label>
            <input
              id="rca-comment"
              className="flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-sm"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
            />
            <button type="submit" className="rounded-md bg-accent px-3 py-1.5 text-sm text-white">
              Post
            </button>
          </form>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold">Activity</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {activity?.map((log) => (
              <li key={log.id} className="border-b border-border pb-1 last:border-b-0">
                <span className="font-medium">{log.actor.name}</span> {log.action}
                <span className="ml-2 text-xs text-text-muted">{new Date(log.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
