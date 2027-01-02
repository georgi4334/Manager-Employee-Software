-- Comments on tasks and their moves from status to status (docs/adr/0053-comments-on-tasks.md). Adds only: the previous
-- release neither reads nor writes it, and a task it deletes takes the rows along.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- CreateTable
CREATE TABLE "task_activity" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "task_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "author_employee_id" UUID,
    "body" TEXT,
    "from_status" TEXT,
    "to_status" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMPTZ(6),

    CONSTRAINT "task_activity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_activity_tenant_id_task_id_id_idx" ON "task_activity"("tenant_id", "task_id", "id");

-- CreateIndex
CREATE INDEX "task_activity_tenant_id_author_employee_id_idx" ON "task_activity"("tenant_id", "author_employee_id");

-- AddForeignKey
ALTER TABLE "task_activity" ADD CONSTRAINT "task_activity_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_activity" ADD CONSTRAINT "task_activity_tenant_id_task_id_fkey" FOREIGN KEY ("tenant_id", "task_id") REFERENCES "task"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_activity" ADD CONSTRAINT "task_activity_tenant_id_author_employee_id_fkey" FOREIGN KEY ("tenant_id", "author_employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Value rules (the API validates too; the database is the last line of defence).
-- A comment has an author and a text, a move has two different statuses; neither has the fields of the other.
ALTER TABLE "task_activity" ADD CONSTRAINT "task_activity_kind_check" CHECK (
  CASE "kind"
    WHEN 'comment' THEN
      "author_employee_id" IS NOT NULL AND "body" IS NOT NULL AND "from_status" IS NULL AND "to_status" IS NULL
    WHEN 'status' THEN
      "body" IS NULL AND "edited_at" IS NULL AND "from_status" IS NOT NULL AND "to_status" IS NOT NULL
      AND "from_status" <> "to_status"
    ELSE FALSE
  END
);
ALTER TABLE "task_activity" ADD CONSTRAINT "task_activity_body_check"
  CHECK ("body" IS NULL OR length("body") BETWEEN 1 AND 2000);
ALTER TABLE "task_activity" ADD CONSTRAINT "task_activity_status_check" CHECK (
  ("from_status" IS NULL OR "from_status" IN ('todo', 'in_progress', 'review', 'done'))
  AND ("to_status" IS NULL OR "to_status" IN ('todo', 'in_progress', 'review', 'done'))
);

-- Tenant isolation (docs/adr/0001-multi-tenancy-rls.md).
SELECT public.enable_tenant_rls('public.task_activity');

COMMIT;
