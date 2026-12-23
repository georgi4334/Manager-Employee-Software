-- Auto check-out (docs/adr/0009-attendance.md): the open record closes itself at this instant, when today's total
-- reaches the target. Nullable and unread by the previous release (expand only).
ALTER TABLE "attendance_record" ADD COLUMN "auto_checkout_at" TIMESTAMPTZ(6);

-- Only after the check-in and within the 16 hours a record may last.
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_auto_checkout_check"
  CHECK ("auto_checkout_at" IS NULL
      OR ("auto_checkout_at" > "check_in_at" AND "auto_checkout_at" - "check_in_at" <= interval '16 hours'));

-- Reads and the hourly sweep close what is due: only open records with a moment set.
CREATE INDEX "attendance_record_auto_checkout_idx" ON "attendance_record"("auto_checkout_at")
  WHERE "check_out_at" IS NULL AND "auto_checkout_at" IS NOT NULL;
