import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
  CardHeader,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { instrumentDetailPath } from "@/lib/instrument-path";
import { formatDateLabel } from "@/types/calibration";
import {
  getInstrumentCalibrationHistory,
  instrumentCalibrationPageSize,
} from "../_lib/instrument-calibration-history";

type Props = { id: string; unitId: string | null; page: number };

export async function InstrumentCalibrationHistory({
  id,
  unitId,
  page,
}: Props) {
  const result = await getInstrumentCalibrationHistory(id, unitId, page);
  const pages = Math.max(
    1,
    Math.ceil((result?.total ?? 0) / instrumentCalibrationPageSize),
  );
  function pageHref(targetPage: number): string {
    return (
      instrumentDetailPath(id) +
      "?paginaCalibracoes=" +
      targetPage +
      "#calibracoes-historico"
    );
  }

  return (
    <Card
      id="calibracoes-historico"
      aria-labelledby="instrument-calibration-title"
    >
      <CardHeader>
        <CardTitle>
          <h2 id="instrument-calibration-title" className="font-semibold">
            Histórico de calibrações liberadas
          </h2>
        </CardTitle>
        <CardDescription>Registros associados ao instrumento.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!result ? (
          <p role="alert">
            Não foi possível consultar o histórico de calibração.
          </p>
        ) : result.items.length === 0 ? (
          <p>Nenhuma calibração liberada nesta página.</p>
        ) : (
          <Table className="table-fixed">
            <TableHeader className="bg-muted/60">
              <TableRow>
                <TableHead scope="col" className="w-2/5">
                  Certificado
                </TableHead>
                <TableHead scope="col">Execução</TableHead>
                <TableHead scope="col">Resultado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((item) => {
                const query = new URLSearchParams({ id: item.id });
                if (unitId) query.set("unidade", unitId);
                return (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal wrap-anywhere">
                      <Link
                        className="font-mono font-semibold text-primary hover:underline"
                        href={"/certificados?" + query}
                      >
                        {item.certificate_number}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-normal wrap-anywhere">
                      {formatDateLabel(item.execution_date)}
                    </TableCell>
                    <TableCell className="whitespace-normal wrap-anywhere">
                      {item.result}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {result && (pages > 1 || page > 1) && (
          <nav
            className="flex flex-wrap items-center gap-2"
            aria-label="Páginas do histórico"
          >
            {page > 1 && (
              <Button
                variant="outline"
                render={<Link href={pageHref(Math.min(page - 1, pages))} />}
              >
                <ChevronLeft aria-hidden="true" /> Anterior
              </Button>
            )}
            {page <= pages && (
              <span className="text-sm">
                Página {page} de {pages}
              </span>
            )}
            {page < pages && (
              <Button
                variant="outline"
                render={<Link href={pageHref(page + 1)} />}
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
