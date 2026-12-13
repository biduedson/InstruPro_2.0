BEGIN;

CREATE OR REPLACE FUNCTION public.record_audited_report_export(target_unit uuid, report_key text, file_format text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR (target_unit IS NOT NULL
    AND NOT workspace_private.can_use_instrument_unit(target_unit, false)) THEN
    RAISE EXCEPTION 'workspace_audit_access_forbidden' USING ERRCODE = '42501';
  END IF;
  IF report_key IS NULL OR file_format IS NULL
    OR (target_unit IS NOT NULL AND report_key NOT IN ('inventario-instrumentos', 'calibracoes-realizadas', 'planejamento-calibracoes'))
    OR NOT (
      (file_format IN ('pdf', 'xlsx') AND report_key IN ('inventario-instrumentos', 'calibracoes-realizadas',
        'calibracoes-vencidas', 'instrumentos-reprovados', 'planejamento-calibracoes', 'indicadores-mensais'))
      OR (target_unit IS NULL AND file_format = 'print' AND report_key = 'relatorios')
    ) THEN
    RAISE EXCEPTION 'workspace_audit_export_invalid' USING ERRCODE = '22023';
  END IF;
  PERFORM workspace_private.append_workspace_audit(target_unit,
    CASE file_format WHEN 'print' THEN 'report_print_requested' ELSE 'report_export_prepared' END,
    NULL, NULL, NULL, jsonb_build_object('report', report_key, 'format', file_format));
END;
$$;

COMMIT;
