import { ReportExportButton } from "@/components/shared/report-export-button";
import { displayReportCell, type ReportDefinition } from "../_lib/report-model";
import type { ExportContext } from "../_lib/report-export";

type Props = { report: ReportDefinition; context: ExportContext; unitId?: string };

export function ReportCard({ report, context, unitId }: Props) {
  return (
    <section className="dashboard-panel space-y-4" aria-labelledby="report-summary">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="report-summary" className="text-lg font-semibold">{report.title}</h2>
          <p className="text-sm text-muted-foreground">{report.description}</p>
        </div>
        <ReportExportButton key={JSON.stringify([report.filename, report.filters, context.generatedAt])}
          report={report} context={context} workspaceUnitId={unitId} />
      </div>
      <p className="text-sm">{report.filters}</p>
      <dl className="flex flex-wrap gap-3">
        {report.summary.map((item) => <div key={item.label} className="rounded-md border border-border px-3 py-2">
          <dt className="text-sm text-muted-foreground">{item.label}</dt>
          <dd className="text-lg font-semibold">{displayReportCell(item.value)}</dd>
        </div>)}
      </dl>
    </section>
  );
}
