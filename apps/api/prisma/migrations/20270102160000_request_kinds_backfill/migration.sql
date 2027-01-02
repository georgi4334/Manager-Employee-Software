BEGIN;
SET LOCAL lock_timeout = '5s';

-- 20270102150000_requests gave existing workspaces their kinds from "tenant", which forces RLS: an owner without
-- BYPASSRLS saw no workspace there and added nothing. Lifted for this insert only; what exists stays as it is.
ALTER TABLE "tenant" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "request_kind" NO FORCE ROW LEVEL SECURITY;
INSERT INTO "request_kind" ("id", "tenant_id", "key", "handler", "updated_at")
SELECT gen_random_uuid(), t."id", k."key", k."handler", CURRENT_TIMESTAMP
FROM "tenant" t
CROSS JOIN (VALUES ('equipment', 'manager'), ('access', 'manager'), ('certificate', 'hr')) AS k("key", "handler")
ON CONFLICT ("tenant_id", "key") DO NOTHING;
ALTER TABLE "request_kind" FORCE ROW LEVEL SECURITY;
ALTER TABLE "tenant" FORCE ROW LEVEL SECURITY;

COMMIT;
