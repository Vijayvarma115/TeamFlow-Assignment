-- Drop constraint rather than its backing index; Postgres treats the unique
-- constraint as the owning object for this migration.
ALTER TABLE "Project" DROP CONSTRAINT "Project_taskIdBase_key";

-- AlterTable
ALTER TABLE "Task" ALTER COLUMN "taskNumber" DROP DEFAULT,
ALTER COLUMN "shortId" DROP DEFAULT;
