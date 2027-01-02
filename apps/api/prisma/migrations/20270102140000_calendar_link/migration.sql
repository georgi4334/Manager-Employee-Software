-- InTime in another calendar, with a private address (docs/adr/0054-calendar-link.md). Adds only: the previous release
-- knows neither the table nor the column, which has a default.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- AlterTable
ALTER TABLE "tenant" ADD COLUMN     "calendar_links_enabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "calendar_link" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "parts" TEXT[],
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_read_at" TIMESTAMPTZ(6),

    CONSTRAINT "calendar_link_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "calendar_link_token_hash_key" ON "calendar_link"("token_hash");

-- CreateIndex
CREATE INDEX "calendar_link_tenant_id_user_id_idx" ON "calendar_link"("tenant_id", "user_id");

-- AddForeignKey
ALTER TABLE "calendar_link" ADD CONSTRAINT "calendar_link_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_link" ADD CONSTRAINT "calendar_link_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "app_user"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Value rules (the API validates too; the database is the last line of defence).
ALTER TABLE "calendar_link" ADD CONSTRAINT "calendar_link_kind_check"
  CHECK ("kind" IN ('google', 'outlook', 'apple', 'other'));
-- COALESCE: a missing list must not count as a valid one.
ALTER TABLE "calendar_link" ADD CONSTRAINT "calendar_link_parts_check" CHECK (
  COALESCE(cardinality("parts"), 0) BETWEEN 1 AND 4
  AND "parts" <@ ARRAY['events', 'leave', 'meetings', 'days_off']::text[]
);
-- Only a SHA-256 hash fits, never the secret itself.
ALTER TABLE "calendar_link" ADD CONSTRAINT "calendar_link_token_hash_check"
  CHECK ("token_hash" ~ '^[0-9a-f]{64}$');

-- Tenant isolation (docs/adr/0001-multi-tenancy-rls.md).
SELECT public.enable_tenant_rls('public.calendar_link');

COMMIT;
