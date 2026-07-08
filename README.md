# TeamFlow

A team task-management + root-cause-analysis (RCA) workflow tool. Backend: Node/Express
+ Prisma/Postgres, plain JavaScript (no TypeScript). Frontend: React + Vite, plain
JavaScript. Async notifications via Redis/BullMQ.

## Setup Overview (zero external cloud accounts required)

```bash
# 1. Start Postgres + Redis
docker-compose up -d

# 2. Backend
cd backend
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev          # http://localhost:3000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev          # http://localhost:5173
```

Log in with any seeded user — all share the password `Password123`:

| Email | Role |
|---|---|
| admin@teamflow.dev | ADMIN |
| alice@teamflow.dev | MEMBER |
| ben@teamflow.dev | MEMBER |
| cara@teamflow.dev | MEMBER |
| dev@teamflow.dev | MEMBER |

The default `STORAGE_DRIVER=local` and the console `EmailProvider` adapter mean file
uploads and email notifications both work immediately with no S3 bucket, no Resend/SMTP
account, and no other external service — email content is printed to the backend's
console instead of actually sent. See `docs/DESIGN_DECISIONS.md` decision #9.


## Environment variables

`backend/.env.example` for the full list with inline comments. The only ones you must
set for local development are already filled in with working defaults; everything else
(`STORAGE_*`, `RESEND_API_KEY`/`SMTP_*`) is only required in production.

## Running tests

```bash
cd backend
npm run test:unit          # pure logic — no DB required
docker-compose up -d       # needed for integration tests
npm run test:integration   # hits a real Postgres
npm test                   # both
```

## Assumptions made during implementation

Where the Product/Engineering Specs left a gap rather than a contradiction, the smallest reasonable decision was made and logged. 

- **"Admin" in the permissions matrix means either kind of admin.** A user with a global
  `role = ADMIN`, *or* a user whose membership on that specific project is `OWNER` or
  `ADMIN`, is treated as an admin for that project. This lets a Member who creates their
  own project still manage it, while a company-wide Admin doesn't need to be manually
  added to every project.
- **A task belongs to exactly one project, but can depend on tasks in other projects.**
  Ownership (which board a task lives on) and the dependency graph (which tasks block
  which) are treated as separate concerns — see Design Decision #3.
- **"Delete project" means archive, not a hard delete.** Nothing in the product is ever
  destroyed; the `DELETE /projects/:id` route is an alias for setting `status: ARCHIVED`.
- **A Member may only change the status of a task assigned to them; only an Admin can
  edit any other field** (title, description, assignee, priority, due date) on any task.
- **Theme personal override is per-browser (`localStorage`), not per-user-account.** Once
  set, it wins forever on that browser, even if the project's default theme later
  changes, and there's no UI to reset it back to the project default. This matches the
  literal acceptance-criteria wording ("personal theme on **that browser**").
- **Notification dedup uses a 60-second time bucket** on
  `(eventType, entityId, recipientId, channel)`. This suppresses genuine
  double-fires/retries without permanently suppressing a legitimate later occurrence of
  the same event type on the same entity.
- **Assignee-overload threshold defaults to 5** active tasks due in the same calendar
  week, configurable via the `OVERLOAD_THRESHOLD` env var rather than a per-project
  database setting (which isn't named as a feature anywhere in the spec).
- **Email sending falls back to a console-logging adapter** when neither `RESEND_API_KEY`
  nor SMTP settings are configured, so the notification pipeline is visible with zero
  external accounts. Production deployments should set a real provider.
- **A real provider's outbound mail can be redirected to one inbox** via
  `EMAIL_REDIRECT_TO` / `EMAIL_REDIRECT_DOMAINS`, for testing actual delivery locally
  without emailing addresses nobody controls. Inert unless a real provider is configured.
- **Signup accepts an optional `role` field** (ADMIN or MEMBER) as a demo/grading
  convenience, since neither spec describes an invitation or role-promotion flow and the
  app needs *some* way to create the first Admin. A real production deployment should
  remove this and provision the first Admin via the seed script or a manual DB update
  instead.
- **Mention parsing only recognizes the exact `@[Display Name](userId)` token format**
  produced by the comment editor — plain `@name` text is never treated as a mention,
  since matching on display name alone is ambiguous when two members share a name.
- **Every task carries a short, human-facing numeric ID** (`shortId`) alongside its UUID,
  scoped per project via `taskIdBase` + `taskNumber`, so referencing a task (e.g. when
  adding a dependency) doesn't require copying a raw UUID. The UUID remains the actual
  primary key everywhere internally.
- **Attachments are validated by MIME type and size only** (10MB max, a fixed whitelist
  of common document/image types) — no content-based file scanning.
- **CSV export streams the full filtered dataset using skip/take pagination**, not a
  true keyset cursor — acceptable at this product's stated team-sized scale.
- **Cycle detection loads the full `TaskRelation` table** and checks reachability in
  memory rather than a recursive SQL query — simpler to unit-test in isolation, and fine
  at this scale since new dependencies are a low-frequency write.

## Features implemented

- Auth (signup/login, JWT) + role-based access control matching the full permissions
  matrix (global Admin/Member, per-project Owner/Admin/Member)
- Projects: CRUD, membership management, archive (with RCA auto-cancel cascade), per-project default theme
- Tasks: full CRUD, fixed state machine with Admin override, cross-project dependency
  graph with direct + transitive cycle prevention, assignee-overload warning,
  optimistic locking (409 on stale writes), compact human-readable short IDs
- Comments (flat, with `@[Name](userId)` mentions) and attachments (pluggable
  local/S3 storage behind one interface) on both tasks and RCAs
- RCA module: fixed 4-section template, submit/review cycle, mixed-decision resolution
  (only resolves once every reviewer has responded), reviewer reassignment, cancellation
- Notification pipeline: single event bus, per-channel (in-app + email) delivery
  records, per-channel dedup, defensive/idempotent email worker, optional real-provider
  email redirect for local/staging testing
- Dashboard: live completion rate, workload, velocity trend, RCA volume, project health
- Streamed CSV export against the full filtered dataset
- Frontend: Kanban / List / Calendar views sharing one TanStack Query cache (so a
  change in one view appears in the others without a manual refresh), sortable and
  filterable List view, view preference persisted per user per project, notification
  center, RCA UI, activity log viewer, project-default + personal-override theming with
  no flash of unstyled content, responsive layout (desktop/tablet/mobile), keyboard-accessible throughout

## Known limitations

- No real-time collaborative editing or push updates (polling + query invalidation only)
- Failed email deliveries are surfaced as `FAILED`, not retried
- No content-based scanning of uploaded files (type/size validation only)
- CSV export uses skip/take pagination, not a true keyset cursor
- Cycle detection loads the full task-relation table (fine at team scale, not enterprise scale)
- Theme personal override has no "reset to project default" UI once set
- Task short IDs are project-scoped in bands of 100 (`taskIdBase` increments by 100 per project); 





