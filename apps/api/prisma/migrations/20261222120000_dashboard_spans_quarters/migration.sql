-- Dashboard widths become quarters (docs/adr/0044-dashboard-grid.md): 1 = 1/4, 2 = 1/2, 3 = 3/4, 4 = full row.
-- Stored thirds map to: 1/3 -> 1/4 (1), 2/3 -> 1/2 (2), full (3) -> full (4).
ALTER TABLE "dashboard_layout" DROP CONSTRAINT "dashboard_layout_spans_check";

-- The table forces RLS (the owner has no policy), so lift it for this update only.
ALTER TABLE "dashboard_layout" NO FORCE ROW LEVEL SECURITY;

UPDATE "dashboard_layout"
SET "widget_spans" = ARRAY(
  SELECT CASE WHEN s = 3 THEN 4 ELSE s END
  FROM unnest("widget_spans") WITH ORDINALITY AS t(s, i)
  ORDER BY i
)::SMALLINT[]
WHERE 3 = ANY("widget_spans");

ALTER TABLE "dashboard_layout" FORCE ROW LEVEL SECURITY;

ALTER TABLE "dashboard_layout" ADD CONSTRAINT "dashboard_layout_spans_check"
  CHECK (
    "widget_spans" IS NOT NULL
    AND cardinality("widget_spans") <= 50
    AND "widget_spans" <@ ARRAY[1, 2, 3, 4]::SMALLINT[]
  );
