import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ReportMonthlyChart } from "./report-monthly-chart";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayReportCell, type ReportDefinition } from "../_lib/report-model";
import { reportHref, type ReportSelection } from "../_lib/report-selection";

const pageSize = 50;

export function ReportPreview({
  report,
  selected,
}: {
  report: ReportDefinition;
  selected: ReportSelection;
}) {
  const sectionIndex = Math.min(selected.secao, report.sections.length);
  const section = report.sections[sectionIndex - 1];
  if (!section) return null;
  const pages = Math.max(1, Math.ceil(section.rows.length / pageSize));
  const page = Math.min(selected.pagina, pages);
  const first = (page - 1) * pageSize;
  const rows = section.rows.slice(first, first + pageSize);
  return (
    <Card role="region" aria-labelledby="report-preview">
      <CardHeader>
        <CardTitle>
          <h2 id="report-preview">Prévia</h2>
        </CardTitle>
        <CardDescription>
          O PDF e o Excel incluem todas as seções e registros dos filtros acima.
        </CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
        <nav className="flex flex-wrap gap-2" aria-label="Seções do relatório">
          {report.sections.map((item, index) => (
            <Button
              key={item.title}
              variant={index + 1 === sectionIndex ? "secondary" : "outline"}
              render={
                <Link
                  href={reportHref(selected, index + 1)}
                  aria-current={index + 1 === sectionIndex ? "page" : undefined}
                />
              }
            >
              {item.title} · {item.rows.length}
            </Button>
          ))}
        </nav>
        {section.note && (
          <p className="text-sm text-muted-foreground">{section.note}</p>
        )}
        {report.filename === "indicadores-mensais" && (
          <ReportMonthlyChart rows={rows} />
        )}
        {rows.length ? (
          <div className="rounded-md border">
            <Table>
              <TableCaption className="sr-only">{section.title}</TableCaption>
              <TableHeader>
                <TableRow>
                  {section.columns.map((column) => (
                    <TableHead key={column.label} scope="col">
                      {column.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={first + index}>
                    {row.map((value, column) => (
                      <TableCell key={column}>
                        {displayReportCell(value, section.columns[column])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                Nenhum registro nesta seção para os filtros escolhidos.
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
        {pages > 1 && (
          <nav
            className="flex flex-wrap items-center gap-2"
            aria-label="Páginas da prévia"
          >
            {page > 1 && (
              <Button
                variant="outline"
                render={
                  <Link href={reportHref(selected, sectionIndex, page - 1)} />
                }
              >
                <ChevronLeft aria-hidden="true" /> Anterior
              </Button>
            )}
            <span className="text-sm">
              Página {page} de {pages}
            </span>
            {page < pages && (
              <Button
                variant="outline"
                render={
                  <Link href={reportHref(selected, sectionIndex, page + 1)} />
                }
              >
                Próxima <ChevronRight aria-hidden="true" />
              </Button>
            )}
          </nav>
        )}
      </CardContent>
    </Card>
  );
}
