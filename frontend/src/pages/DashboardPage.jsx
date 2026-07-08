import { useParams } from 'react-router-dom';
import { useDashboard, useProject } from '../hooks/queries.js';
import { LoadingState, ErrorState } from '../components/States.jsx';
import TopNav from '../components/TopNav.jsx';

const HEALTH_COLOR = {
  HEALTHY: 'bg-green-100 text-green-700',
  ON_TRACK: 'bg-blue-100 text-blue-700',
  AT_RISK: 'bg-red-100 text-red-700',
  NO_DATA: 'bg-gray-100 text-gray-700',
};

export default function DashboardPage() {
  const { projectId } = useParams();
  const { data: project } = useProject(projectId);
  const { data, isLoading, isError, refetch } = useDashboard(projectId);

  if (isLoading) return <LoadingState label="Loading dashboard…" />;
  if (isError) return <ErrorState onRetry={refetch} />;

  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-lg font-semibold">{project?.name} — Dashboard</h1>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${HEALTH_COLOR[data.projectHealth]}`}>{data.projectHealth}</span>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Completion rate" value={`${data.completionRate}%`} />
          <Stat label="Overdue tasks" value={data.overdueCount} />
          <Stat label="Open RCAs" value={data.rcaVolume.total} />
          <Stat label="Total tasks" value={Object.values(data.taskCountByStatus).reduce((a, b) => a + b, 0)} />
        </div>

        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold">Tasks by status</h2>
          <div className="flex flex-col gap-1">
            {Object.entries(data.taskCountByStatus).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-sm">
                <span>{status.replace('_', ' ')}</span>
                <span>{count}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold">RCA volume by status</h2>
          <div className="flex flex-col gap-1">
            {Object.entries(data.rcaVolume.byStatus).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-sm">
                <span>{status.replace('_', ' ')}</span>
                <span>{count}</span>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold">Weekly velocity (recent status updates)</h2>
          <div className="flex flex-col gap-1">
            {Object.entries(data.velocityTrend).map(([week, count]) => (
              <div key={week} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-sm">
                <span>{week}</span>
                <span>{count}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-md border border-border bg-surface p-3">
      <p className="text-xs text-text-muted">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
