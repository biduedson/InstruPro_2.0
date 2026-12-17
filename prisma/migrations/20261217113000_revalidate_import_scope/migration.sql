BEGIN;

ALTER FUNCTION public.confirm_measurement_import(uuid, integer, uuid, text, text, text, jsonb) SET SCHEMA workspace_private;
REVOKE ALL ON FUNCTION workspace_private.confirm_measurement_import(uuid, integer, uuid, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.confirm_measurement_import(
  target_draft uuid, expected_version integer, batch_id uuid, source_file text, source_sheet text, source_unit text, readings jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target_unit uuid;
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;

  SELECT draft.workspace_unit_id INTO target_unit FROM public.calibration_execution_drafts AS draft
  WHERE draft.id = target_draft AND draft.user_id = auth.uid() FOR UPDATE;
  IF FOUND AND NOT public.can_operate_instrument_scope(target_unit) THEN
    RAISE EXCEPTION 'measurement_import_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN workspace_private.confirm_measurement_import(
    target_draft, expected_version, batch_id, source_file, source_sheet, source_unit, readings
  );
END;
$$;

ALTER FUNCTION public.confirm_inventory_import(uuid, jsonb) SET SCHEMA workspace_private;
REVOKE ALL ON FUNCTION workspace_private.confirm_inventory_import(uuid, jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.confirm_inventory_import(batch_id uuid, batch_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.can_operate_workspace() THEN
    RAISE EXCEPTION 'inventory_import_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN workspace_private.confirm_inventory_import(batch_id, batch_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_measurement_import(uuid, integer, uuid, text, text, text, jsonb),
  public.confirm_inventory_import(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_measurement_import(uuid, integer, uuid, text, text, text, jsonb),
  public.confirm_inventory_import(uuid, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
