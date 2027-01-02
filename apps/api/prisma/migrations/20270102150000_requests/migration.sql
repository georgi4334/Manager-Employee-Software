BEGIN;
SET LOCAL lock_timeout = '5s';

-- CreateTable
CREATE TABLE "request_kind" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "key" TEXT,
    "name" TEXT,
    "handler" TEXT NOT NULL,
    "handler_employee_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "request_kind_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL DEFAULT app_current_tenant(),
    "employee_id" UUID NOT NULL,
    "kind_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "handler_employee_id" UUID,
    "answer" TEXT,
    "decided_by_employee_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "request_kind_tenant_id_id_key" ON "request_kind"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "request_kind_tenant_id_key_key" ON "request_kind"("tenant_id", "key");

-- CreateIndex
CREATE INDEX "request_tenant_id_employee_id_idx" ON "request"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "request_tenant_id_status_handler_employee_id_idx" ON "request"("tenant_id", "status", "handler_employee_id");

-- CreateIndex
CREATE INDEX "request_tenant_id_closed_at_idx" ON "request"("tenant_id", "closed_at");

-- CreateIndex
CREATE UNIQUE INDEX "request_tenant_id_id_key" ON "request"("tenant_id", "id");

-- AddForeignKey
ALTER TABLE "request_kind" ADD CONSTRAINT "request_kind_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_kind" ADD CONSTRAINT "request_kind_tenant_id_handler_employee_id_fkey" FOREIGN KEY ("tenant_id", "handler_employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_tenant_id_employee_id_fkey" FOREIGN KEY ("tenant_id", "employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_tenant_id_kind_id_fkey" FOREIGN KEY ("tenant_id", "kind_id") REFERENCES "request_kind"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_tenant_id_handler_employee_id_fkey" FOREIGN KEY ("tenant_id", "handler_employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request" ADD CONSTRAINT "request_tenant_id_decided_by_employee_id_fkey" FOREIGN KEY ("tenant_id", "decided_by_employee_id") REFERENCES "employee"("tenant_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- One name only once per workspace, without regard to case.
CREATE UNIQUE INDEX "request_kind_tenant_id_name_key" ON "request_kind"("tenant_id", lower("name"));

-- Value rules (the API validates too; the database is the last line of defence).
ALTER TABLE "request_kind" ADD CONSTRAINT "request_kind_key_check"
  CHECK ("key" IN ('equipment', 'access', 'certificate'));
ALTER TABLE "request_kind" ADD CONSTRAINT "request_kind_name_check"
  CHECK (("key" IS NOT NULL OR "name" IS NOT NULL) AND char_length("name") BETWEEN 1 AND 60);
-- A named person is there exactly when the kind goes to one.
ALTER TABLE "request_kind" ADD CONSTRAINT "request_kind_handler_check"
  CHECK ("handler" IN ('manager', 'hr', 'person') AND ("handler" = 'person') = ("handler_employee_id" IS NOT NULL));
ALTER TABLE "request" ADD CONSTRAINT "request_status_check"
  CHECK ("status" IN ('waiting', 'approved', 'done', 'declined', 'withdrawn'));
ALTER TABLE "request" ADD CONSTRAINT "request_text_check"
  CHECK (char_length("body") BETWEEN 1 AND 500 AND char_length("answer") BETWEEN 1 AND 500);
-- Finished requests, and only those, have the moment their 12 months start.
ALTER TABLE "request" ADD CONSTRAINT "request_closed_check"
  CHECK (("closed_at" IS NOT NULL) = ("status" IN ('done', 'declined', 'withdrawn')));
-- Nobody takes care of or decides their own request.
ALTER TABLE "request" ADD CONSTRAINT "request_not_own_check"
  CHECK ("handler_employee_id" <> "employee_id" AND "decided_by_employee_id" <> "employee_id");

-- The kinds every workspace starts with; new workspaces get them when they are created (RequestKindsService).
INSERT INTO "request_kind" ("id", "tenant_id", "key", "handler", "updated_at")
SELECT gen_random_uuid(), t."id", k."key", k."handler", CURRENT_TIMESTAMP
FROM "tenant" t
CROSS JOIN (VALUES ('equipment', 'manager'), ('access', 'manager'), ('certificate', 'hr')) AS k("key", "handler");

-- Tenant isolation (docs/adr/0001-multi-tenancy-rls.md).
SELECT public.enable_tenant_rls('public.request_kind');
SELECT public.enable_tenant_rls('public.request');

COMMIT;
