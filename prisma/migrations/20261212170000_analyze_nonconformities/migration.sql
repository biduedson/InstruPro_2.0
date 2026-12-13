BEGIN;

CREATE FUNCTION public.get_nonconformity_insights(
  target_unit uuid, starts_on date, ends_on date, target_instrument uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  insights jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT workspace_private.can_use_instrument_unit(target_unit, false) THEN
    RAISE EXCEPTION 'nonconformity_insights_forbidden' USING ERRCODE = '42501';
  END IF;
  IF starts_on IS NULL OR ends_on IS NULL OR starts_on > ends_on THEN
    RAISE EXCEPTION 'nonconformity_insights_invalid_period' USING ERRCODE = '22023';
  END IF;

  WITH released AS MATERIALIZED (
    SELECT calibration.id, calibration.instrument_id, calibration.execution_date, calibration.created_at,
      calibration.procedure, calibration.procedure_revision_id, calibration.snapshot, calibration.points, calibration.result
    FROM public.calibrations AS calibration
    WHERE calibration.workspace_unit_id = target_unit AND calibration.review_state = 'released'
      AND calibration.execution_date BETWEEN starts_on AND ends_on
      AND (target_instrument IS NULL OR calibration.instrument_id = target_instrument)
  ),
  breakdown AS (
    SELECT dimension.kind, min(dimension.label) AS label, count(*) AS total,
      count(*) FILTER (WHERE result = 'Reprovado') AS failed
    FROM released
    CROSS JOIN LATERAL (VALUES
      ('model', nullif(btrim(snapshot->>'model'), '')),
      ('manufacturer', nullif(btrim(snapshot->>'manufacturer'), '')),
      ('area', nullif(btrim(snapshot->>'area'), ''))
    ) AS dimension(kind, label)
    GROUP BY dimension.kind, lower(dimension.label)
  ),
  occurrences AS (
    SELECT latest.instrument_id, latest.instrument_tag AS tag, latest.total, latest.impact_until AS last_failure
    FROM (
      SELECT DISTINCT ON (item.instrument_id) item.instrument_id, item.instrument_tag, item.impact_until,
        count(*) OVER (PARTITION BY item.instrument_id) AS total
      FROM released
      JOIN public.instrument_nonconformities AS item ON item.calibration_id = released.id
      WHERE item.workspace_unit_id = target_unit
      ORDER BY item.instrument_id, item.impact_until DESC, item.opened_at DESC, item.id DESC
    ) AS latest
    WHERE latest.total >= 2
  ),
  -- Compare the next As Found to the previous calibration in the same unit, even before the period.
  comparisons AS (
    SELECT current_calibration.id AS calibration_id, previous.id AS previous_calibration_id,
      current_calibration.instrument_id, current_calibration.snapshot->>'tag' AS tag,
      current_calibration.execution_date AS current_date, current_calibration.created_at, previous.execution_date AS previous_date,
      current_calibration.snapshot->>'unit' AS unit, greatest_change.*
    FROM released AS current_calibration
    CROSS JOIN LATERAL (
      SELECT calibration.id, calibration.execution_date, calibration.procedure, calibration.procedure_revision_id,
        calibration.snapshot, calibration.points
      FROM public.calibrations AS calibration
      WHERE calibration.workspace_unit_id = target_unit AND calibration.review_state = 'released'
        AND calibration.instrument_id = current_calibration.instrument_id
        AND (calibration.execution_date, calibration.created_at, calibration.id)
          < (current_calibration.execution_date, current_calibration.created_at, current_calibration.id)
      ORDER BY calibration.execution_date DESC, calibration.created_at DESC, calibration.id DESC
      LIMIT 1
    ) AS previous
    CROSS JOIN LATERAL (
      WITH mean_errors AS (
        SELECT reading.source, (sample->>'reference')::numeric AS reference, sample->>'cycle' AS cycle,
          avg((sample->>'indicated')::numeric - (sample->>'reference')::numeric) AS signed_error
        FROM (VALUES
          ('current', current_calibration.points, 'As Found'),
          ('previous', previous.points, CASE WHEN previous.points @> '[{"phase":"As Left"}]'::jsonb
            THEN 'As Left' ELSE 'As Found' END)
        ) AS reading(source, points, phase)
        CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(reading.points) = 'array'
          THEN reading.points ELSE '[]'::jsonb END) AS point(sample)
        WHERE sample->>'phase' = reading.phase AND sample->>'cycle' IN ('Ascendente', 'Descendente')
          AND jsonb_typeof(sample->'reference') = 'number' AND jsonb_typeof(sample->'indicated') = 'number'
        GROUP BY reading.source, (sample->>'reference')::numeric, sample->>'cycle'
      )
      SELECT observed.reference, observed.cycle, before.signed_error AS previous_error,
        observed.signed_error AS current_error, observed.signed_error - before.signed_error AS delta,
        count(*) OVER () AS comparable_points
      FROM mean_errors AS observed
      JOIN mean_errors AS before USING (reference, cycle)
      WHERE observed.source = 'current' AND before.source = 'previous'
      ORDER BY abs(observed.signed_error - before.signed_error) DESC, observed.reference, observed.cycle
      LIMIT 1
    ) AS greatest_change
    WHERE nullif(current_calibration.snapshot->>'unit', '') = previous.snapshot->>'unit'
      AND current_calibration.snapshot->'variable' = previous.snapshot->'variable'
      AND current_calibration.snapshot->'range_min' = previous.snapshot->'range_min'
      AND current_calibration.snapshot->'range_max' = previous.snapshot->'range_max'
      AND current_calibration.procedure = previous.procedure
      AND current_calibration.procedure_revision_id IS NOT DISTINCT FROM previous.procedure_revision_id
  ),
  recent_comparisons AS (
    SELECT comparisons.*, count(*) OVER () AS total_comparisons
    FROM comparisons ORDER BY comparisons.current_date DESC, created_at DESC, calibration_id DESC LIMIT 100
  )
  SELECT jsonb_build_object(
    'released', (SELECT count(*) FROM released),
    'failed', (SELECT count(*) FROM released WHERE result = 'Reprovado'),
    'breakdown', coalesce((SELECT jsonb_agg(to_jsonb(breakdown) ORDER BY kind, failed DESC, total DESC, label) FROM breakdown), '[]'::jsonb),
    'recurrences', coalesce((SELECT jsonb_agg(to_jsonb(occurrences) ORDER BY total DESC, last_failure DESC, instrument_id) FROM occurrences), '[]'::jsonb),
    'drift_total', coalesce((SELECT max(total_comparisons) FROM recent_comparisons), 0),
    'drift', coalesce((SELECT jsonb_agg(to_jsonb(recent_comparisons) - 'total_comparisons'
      ORDER BY recent_comparisons.current_date DESC, created_at DESC, calibration_id DESC) FROM recent_comparisons), '[]'::jsonb)
  ) INTO insights;
  RETURN insights;
END;
$$;

REVOKE ALL ON FUNCTION public.get_nonconformity_insights(uuid, date, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_nonconformity_insights(uuid, date, date, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
