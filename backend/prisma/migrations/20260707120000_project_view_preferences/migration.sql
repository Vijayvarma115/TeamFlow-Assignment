-- Persist per-user, per-project board view preferences.
CREATE TYPE "ViewMode" AS ENUM ('KANBAN', 'LIST', 'CALENDAR');

CREATE TABLE "ProjectViewPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "viewMode" "ViewMode" NOT NULL DEFAULT 'KANBAN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectViewPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProjectViewPreference_userId_projectId_key" ON "ProjectViewPreference"("userId", "projectId");
CREATE INDEX "ProjectViewPreference_projectId_idx" ON "ProjectViewPreference"("projectId");

ALTER TABLE "ProjectViewPreference"
  ADD CONSTRAINT "ProjectViewPreference_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectViewPreference"
  ADD CONSTRAINT "ProjectViewPreference_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;