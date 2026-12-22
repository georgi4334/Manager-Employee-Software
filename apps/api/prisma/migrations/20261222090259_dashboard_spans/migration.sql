-- Widget widths in thirds, parallel to "widgets" (docs/adr/0044-dashboard-grid.md).
-- Expand step: existing rows get an empty list (= every widget at its default width). There is deliberately no
-- length check against "widgets": the previous release writes "widgets" only.
ALTER TABLE "dashboard_layout" ADD COLUMN "widget_spans" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[];

ALTER TABLE "dashboard_layout" ADD CONSTRAINT "dashboard_layout_spans_check"
  CHECK (
    "widget_spans" IS NOT NULL
    AND cardinality("widget_spans") <= 50
    AND "widget_spans" <@ ARRAY[1, 2, 3]::SMALLINT[]
  );
