import Link from "next/link";
import { ArrowRight, FileCheck2, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateLabel } from "@/types/calibration";
import type { CertificateChoice } from "../_lib/certificate-access-data";

export type CertificateFilters = { q: string; resultado: string; ano: string };

type Props = {
  certificates: CertificateChoice[];
  filters: CertificateFilters;
  workspaceUnitId?: string;
  onSelect: (id: string) => void;
};

export function CertificateList({ certificates, filters, workspaceUnitId, onSelect }: Props) {
  const search = filters.q.toLocaleLowerCase("pt-BR");
  const results = [...new Set(certificates.map((item) => item.result))].sort();
  const years = [...new Set(certificates.map((item) => item.execution_date.slice(0, 4)))].sort().reverse();
  const matches = certificates.filter((item) =>
    (!search || [item.certificate_number, item.snapshot.tag, item.snapshot.description].some(
      (value) => value?.toLocaleLowerCase("pt-BR").includes(search),
    )) &&
    (!filters.resultado || item.result === filters.resultado) &&
    (!filters.ano || item.execution_date.startsWith(filters.ano + "-")),
  );
  const resetHref = workspaceUnitId ? "/certificados?unidade=" + workspaceUnitId : "/certificados";

  return (
    <section className="no-print grid min-w-0 gap-4" aria-labelledby="certificate-list-heading">
      <Card size="sm">
        <CardContent>
          <form action="/certificados" method="get" aria-label="Filtros dos certificados"
            className="grid min-w-0 gap-2 min-[360px]:grid-cols-2 xl:grid-cols-[minmax(14rem,2fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_auto_auto]">
            {workspaceUnitId && <input type="hidden" name="unidade" value={workspaceUnitId} />}
            <div className="relative min-w-0 min-[360px]:col-span-2 xl:col-span-1">
              <FieldLabel htmlFor="certificate-filter-q" className="sr-only">Buscar certificado</FieldLabel>
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="certificate-filter-q" name="q" type="search" defaultValue={filters.q} maxLength={120}
                placeholder="Número do certificado ou TAG" className="h-11 bg-muted/45 pl-9" />
            </div>
            <div className="min-w-0">
              <FieldLabel htmlFor="certificate-filter-result" className="sr-only">Resultado</FieldLabel>
              <NativeSelect id="certificate-filter-result" name="resultado" defaultValue={filters.resultado} className="w-full [&>select]:h-11">
                <NativeSelectOption value="">Todos os resultados</NativeSelectOption>
                {results.map((result) => <NativeSelectOption key={result}>{result}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div className="min-w-0">
              <FieldLabel htmlFor="certificate-filter-year" className="sr-only">Ano da calibração</FieldLabel>
              <NativeSelect id="certificate-filter-year" name="ano" defaultValue={filters.ano} className="w-full [&>select]:h-11">
                <NativeSelectOption value="">Todos os anos</NativeSelectOption>
                {years.map((year) => <NativeSelectOption key={year}>{year}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <Button type="submit" variant="outline"><Search aria-hidden="true" /> Buscar</Button>
            <Button nativeButton={false} role="link" variant="ghost" render={<Link href={resetHref} />}>
              <X aria-hidden="true" /> Limpar
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="min-w-0 gap-0">
        <CardHeader className="pb-4">
          <CardTitle><h2 id="certificate-list-heading" className="font-semibold">Certificados de calibração</h2></CardTitle>
          <CardDescription>Consulte os documentos e seus dados de rastreabilidade.</CardDescription>
        </CardHeader>
        {matches.length === 0 ? (
          <Empty className="rounded-none border-x-0 border-b-0 py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon"><FileCheck2 aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>Nenhum certificado encontrado</EmptyTitle>
              <EmptyDescription>Ajuste a busca ou limpe os filtros para ver os certificados.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table aria-labelledby="certificate-list-heading" className="table-fixed">
            <TableHeader className="border-t bg-muted/65 [&_th]:text-xs [&_th]:text-muted-foreground">
              <TableRow>
                <TableHead scope="col" className="pl-4 lg:w-[22%]">Certificado</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Instrumento</TableHead>
                <TableHead scope="col" className="hidden w-[16%] lg:table-cell">Calibração</TableHead>
                <TableHead scope="col" className="hidden w-[16%] lg:table-cell">Resultado</TableHead>
                <TableHead scope="col" className="w-24 pr-4 text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {matches.map((item) => {
                const approved = item.result === "Aprovado";
                const date = formatDateLabel(item.execution_date);
                const badge = <Badge variant={approved ? "secondary" : "destructive"}
                  className={approved ? "bg-success-soft text-success" : undefined}>{item.result}</Badge>;
                return (
                  <TableRow key={item.id} className="[&_td]:py-3">
                    <TableCell className="pl-4 whitespace-normal wrap-anywhere">
                      <span className="font-mono text-xs font-semibold text-primary">{item.certificate_number}</span>
                      <div className="mt-1.5 space-y-1 text-xs text-muted-foreground lg:hidden">
                        <p className="font-semibold text-foreground">{item.snapshot.tag} · {item.snapshot.description || item.snapshot.variable}</p>
                        <p>{date}{item.technician && " · " + item.technician}</p>
                        {badge}
                      </div>
                    </TableCell>
                    <TableCell className="hidden whitespace-normal wrap-anywhere lg:table-cell">
                      <p className="font-semibold">{item.snapshot.tag} · {item.snapshot.description || item.snapshot.variable}</p>
                      {item.technician && <p className="mt-0.5 text-xs text-muted-foreground">{item.technician}</p>}
                    </TableCell>
                    <TableCell className="hidden tabular-nums lg:table-cell">{date}</TableCell>
                    <TableCell className="hidden lg:table-cell">{badge}</TableCell>
                    <TableCell className="pr-4 text-right">
                      <Button type="button" variant="secondary" size="sm" className="text-primary"
                        aria-label={`Abrir certificado ${item.certificate_number}`} onClick={() => onSelect(item.id)}>
                        Abrir <ArrowRight aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <CardFooter className="text-xs text-muted-foreground" aria-live="polite">{matches.length} de {certificates.length} registros</CardFooter>
      </Card>
    </section>
  );
}
