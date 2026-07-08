-- Add project-scoped task code bases and compact task numbers.
ALTER TABLE "Project" ADD COLUMN "taskIdBase" INTEGER NOT NULL DEFAULT 100;

ALTER TABLE "Task" ADD COLUMN "taskNumber" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "shortId" INTEGER NOT NULL DEFAULT 0;

-- Backfill the seeded/demo projects in creation order so they line up with the
-- compact 100/200/300 ranges.
WITH project_bases AS (
  SELECT
    id,
    ((ROW_NUMBER() OVER (ORDER BY "createdAt" ASC) - 1) * 100) + 100 AS base
  FROM "Project"
)
UPDATE "Project" p
SET "taskIdBase" = project_bases.base
FROM project_bases
WHERE p.id = project_bases.id;

WITH task_numbers AS (
  SELECT
    t.id,
    t."projectId",
    ROW_NUMBER() OVER (PARTITION BY t."projectId" ORDER BY t."createdAt" ASC, t."position" ASC, t.id ASC) AS num
  FROM "Task" t
)
UPDATE "Task" t
SET
  "taskNumber" = task_numbers.num,
  "shortId" = p."taskIdBase" + task_numbers.num
FROM task_numbers
JOIN "Project" p ON p.id = task_numbers."projectId"
WHERE t.id = task_numbers.id;

ALTER TABLE "Project" ADD CONSTRAINT "Project_taskIdBase_key" UNIQUE ("taskIdBase");
ALTER TABLE "Task" ADD CONSTRAINT "Task_shortId_key" UNIQUE ("shortId");
ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_taskNumber_key" UNIQUE ("projectId", "taskNumber");