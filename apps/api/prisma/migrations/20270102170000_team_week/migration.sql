-- Who is in, who is away (docs/adr/0056-who-is-in.md). Adds only: the previous release knows neither the tables nor the
-- column, which has a default.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- AlterTable
ALTER TABLE "tenant" ADD COLUMN     "team_week_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "usual_week" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "employee_id" UUID NOT NULL,
    "places" TEXT[],
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "usual_week_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planned_day" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "employee_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "place" TEXT NOT NULL,

    CONSTRAINT "planned_day_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usual_week_tenant_id_employee_id_key" ON "usual_week"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "planned_day_tenant_id_day_idx" ON "planned_day"("tenant_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "planned_day_tenant_id_employee_id_day_key" ON "planned_day"("tenant_id", "employee_id", "day");

-- AddForeignKey
ALTER TABLE "usual_week" ADD CONSTRAINT "usual_week_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usual_week" ADD CONSTRAINT "usual_week_tenant_id_employee_id_fkey" FOREIGN KEY ("tenant_id", "employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planned_day" ADD CONSTRAINT "planned_day_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planned_day" ADD CONSTRAINT "planned_day_tenant_id_employee_id_fkey" FOREIGN KEY ("tenant_id", "employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Value rules (the API validates too; the database is the last line of defence).
-- COALESCE: a missing list must not count as a valid one.
ALTER TABLE "usual_week" ADD CONSTRAINT "usual_week_places_check" CHECK (
  COALESCE(cardinality("places"), 0) = 7
  AND array_position("places", NULL) IS NULL
  AND "places" <@ ARRAY['office', 'remote', 'field', 'none']::text[]
);
ALTER TABLE "planned_day" ADD CONSTRAINT "planned_day_place_check"
  CHECK ("place" IN ('office', 'remote', 'field'));

-- Tenant isolation (docs/adr/0001-multi-tenancy-rls.md).
SELECT public.enable_tenant_rls('public.usual_week');
SELECT public.enable_tenant_rls('public.planned_day');

COMMIT;
