import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ReportExportButton } from "@/components/shared/report-export-button";
import { displayReportCell, type ReportDefinition } from "../_lib/report-model";
import type { ExportContext } from "../_lib/report-export";

type Props = {
  report: ReportDefinition;
  context: ExportContext;
  unitId?: string;
};

export function ReportCard({ report, context, unitId }: Props) {
  return (
    <Card role="region" aria-labelledby="report-summary">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>
            <h2 id="report-summary">{report.title}</h2>
          </CardTitle>
          <CardDescription>{report.description}</CardDescription>
        </div>
        <ReportExportButton
          key={JSON.stringify([
            report.filename,
            report.filters,
            context.generatedAt,
          ])}
          report={report}
          context={context}
          workspaceUnitId={unitId}
        />
      </CardHeader>
      <CardContent className="space-y-4">
        {report.filters && (
          <p className="text-sm text-muted-foreground">{report.filters}</p>
        )}
        <dl className="flex flex-wrap gap-3">
          {report.summary.map((item) => (
            <Card size="sm" key={item.label} className="gap-1 px-3">
              <dt className="text-sm text-muted-foreground">{item.label}</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {displayReportCell(item.value)}
              </dd>
            </Card>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
