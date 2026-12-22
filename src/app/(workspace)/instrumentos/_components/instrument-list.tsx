import Link from "next/link";
import {
  ArrowUpRight,
  Gauge,
  Inbox,
  Pencil,
  SlidersHorizontal,
} from "lucide-react";
import {
  formatDateLabel,
  getCalibrationStatus,
  type Instrument,
} from "@/types/calibration";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InstrumentFormDialog } from "./instrument-form-dialog";
import { DeleteInstrumentButton } from "./delete-instrument-button";

const statusClasses = {
  "Em dia": "bg-success-soft text-success",
  "Próximo do vencimento": "bg-warning-soft text-warning",
  Vencido: "bg-danger-soft text-danger",
  "Sem calibração": "bg-muted text-muted-foreground",
  Reprovado: "bg-danger-soft text-danger",
} as const;

type Props = {
  instruments: Instrument[];
  today: string;
  planning?: boolean;
  totalCount?: number;
  canEdit?: boolean;
  workspaceUnitId?: string;
};

export function InstrumentList({
  instruments,
  today,
  planning = false,
  totalCount,
  canEdit = true,
  workspaceUnitId,
}: Props) {
  const hasResults = (totalCount ?? instruments.length) > 0;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2 className="flex flex-wrap items-center gap-2 font-semibold">
            {planning
              ? "Cronograma de instrumentos"
              : "Inventário de instrumentos"}
            <Badge variant="secondary">{instruments.length} registros</Badge>
          </h2>
        </CardTitle>
        <CardAction>
          <SlidersHorizontal
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        </CardAction>
      </CardHeader>
      <Table className="min-w-[52rem]">
        <TableHeader className="bg-muted/60">
          <TableRow>
            <TableHead className="pl-4">Instrumento</TableHead>
            <TableHead>Variável / faixa</TableHead>
            <TableHead>Localização</TableHead>
            <TableHead>Estado operacional</TableHead>
            <TableHead>Calibração</TableHead>
            <TableHead>Próximo vencimento</TableHead>
            <TableHead>
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {instruments.map((instrument) => {
            const status = getCalibrationStatus(instrument, today);
            const detail = `/instrumentos/${instrument.id}`;
            return (
              <TableRow key={instrument.id}>
                <TableCell className="max-w-60 pl-4 whitespace-normal">
                  <Link
                    href={detail}
                    className="font-mono text-xs font-semibold text-primary hover:underline"
                  >
                    {instrument.tag}
                  </Link>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {instrument.description}
                  </div>
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5">
                    <Gauge size={14} aria-hidden="true" />
                    {instrument.variable}
                  </span>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {instrument.range_min} – {instrument.range_max}{" "}
                    {instrument.unit}
                  </div>
                </TableCell>
                <TableCell className="max-w-48 whitespace-normal">
                  {instrument.location || "—"}
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {instrument.area}
                  </div>
                </TableCell>
                <TableCell>
                  {instrument.operational_status === "Bloqueado" ? (
                    <Badge variant="destructive">Bloqueado</Badge>
                  ) : (
                    (instrument.operational_status ?? "Não informado")
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className={statusClasses[status]}>
                    {status}
                  </Badge>
                  {instrument.last_result && (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {instrument.last_result}
                    </div>
                  )}
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatDateLabel(instrument.next_calibration)}
                </TableCell>
                <TableCell className="pr-4">
                  <div className="flex items-center gap-2">
                    <Button
                      render={<Link href={detail} />}
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Ver instrumento ${instrument.tag}`}
                    >
                      <ArrowUpRight aria-hidden="true" />
                    </Button>
                    {canEdit && (
                      <>
                        <Button
                          render={<Link href={`${detail}/editar`} />}
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Editar instrumento ${instrument.tag}`}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <DeleteInstrumentButton
                          id={instrument.id}
                          tag={instrument.tag}
                        />
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {!instruments.length && (
        <Empty className="rounded-none border-0 py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {hasResults
                ? "Nenhum instrumento encontrado"
                : "Inventário vazio"}
            </EmptyTitle>
            <EmptyDescription>
              {hasResults
                ? "Ajuste a busca ou os filtros para ver resultados."
                : canEdit
                  ? "Cadastre o primeiro instrumento deste inventário."
                  : "Nenhum instrumento cadastrado neste inventário."}
            </EmptyDescription>
          </EmptyHeader>
          {canEdit && !hasResults && (
            <EmptyContent>
              <InstrumentFormDialog
                mode="create"
                label="Cadastrar instrumento"
                workspaceUnitId={workspaceUnitId}
              />
            </EmptyContent>
          )}
        </Empty>
      )}
      <CardFooter className="flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {planning
            ? "Instrumentos ordenados por vencimento"
            : "Instrumentos ordenados por tag"}
        </span>
        <span>{instruments.length} resultados</span>
      </CardFooter>
    </Card>
  );
}
