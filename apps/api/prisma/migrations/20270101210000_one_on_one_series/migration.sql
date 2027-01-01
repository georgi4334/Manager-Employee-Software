-- 1:1 meetings that repeat, and their reminder (docs/adr/0052-one-on-ones-in-the-calendar.md). Adds only: the previous
-- release neither reads nor writes any of it.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- CreateTable
CREATE TABLE "one_on_one_series" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "manager_employee_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "interval_weeks" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "ended_on" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "one_on_one_series_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "one_on_one" ADD COLUMN "reminded_at" TIMESTAMPTZ(6),
ADD COLUMN "series_date" DATE,
ADD COLUMN "series_id" UUID;

-- CreateIndex
CREATE INDEX "one_on_one_series_tenant_id_manager_employee_id_idx" ON "one_on_one_series"("tenant_id", "manager_employee_id");

-- CreateIndex
CREATE INDEX "one_on_one_series_tenant_id_employee_id_idx" ON "one_on_one_series"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "one_on_one_series_tenant_id_id_key" ON "one_on_one_series"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "one_on_one_tenant_id_scheduled_at_idx" ON "one_on_one"("tenant_id", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "one_on_one_tenant_id_series_id_series_date_key" ON "one_on_one"("tenant_id", "series_id", "series_date");

-- AddForeignKey
ALTER TABLE "one_on_one" ADD CONSTRAINT "one_on_one_tenant_id_series_id_fkey" FOREIGN KEY ("tenant_id", "series_id") REFERENCES "one_on_one_series"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_tenant_id_manager_employee_id_fkey" FOREIGN KEY ("tenant_id", "manager_employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_tenant_id_employee_id_fkey" FOREIGN KEY ("tenant_id", "employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Two people have at most one series that goes on.
CREATE UNIQUE INDEX "one_on_one_series_open_key"
  ON "one_on_one_series"("tenant_id", "manager_employee_id", "employee_id")
  WHERE "ended_on" IS NULL;

-- Value rules (the API validates too; the database is the last line of defence).
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_people_check" CHECK ("manager_employee_id" <> "employee_id");
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_interval_check" CHECK ("interval_weeks" IN (1, 2, 4));
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_time_check" CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "one_on_one_series" ADD CONSTRAINT "one_on_one_series_duration_check" CHECK ("duration_minutes" BETWEEN 15 AND 240);
ALTER TABLE "one_on_one" ADD CONSTRAINT "one_on_one_series_date_check" CHECK (("series_id" IS NULL) = ("series_date" IS NULL));

-- Tenant isolation (docs/adr/0001-multi-tenancy-rls.md).
SELECT public.enable_tenant_rls('public.one_on_one_series');

COMMIT;
