import { ReportExportButton } from "@/components/shared/report-export-button";
import type { ReportDefinition } from "../../relatorios/_lib/report-model";
import type { ExportContext } from "../../relatorios/_lib/report-export";

type Props = {
  report: ReportDefinition;
  context: ExportContext;
  workspaceUnitId?: string;
};

export function InstrumentExportButton(props: Props) {
  return <ReportExportButton {...props} />;
}
