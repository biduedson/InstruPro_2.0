import Link from "next/link";
import { ArrowRight, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { instrumentDetailPath } from "@/lib/instrument-path";
import { formatDateLabel, getCalibrationStatus, type Instrument } from "@/types/calibration";
import { DeleteInstrumentButton } from "./delete-instrument-button";
import { InstrumentStatusBadge } from "./instrument-status-badge";

type Props = { instrument: Instrument; today: string; canEdit: boolean };

export function InstrumentInventoryRow({ instrument, today, canEdit }: Props) {
  const detail = instrumentDetailPath(instrument.id);
  const status = getCalibrationStatus(instrument, today);
  const dueDate = formatDateLabel(instrument.next_calibration);
  const range = `${instrument.range_min} – ${instrument.range_max} ${instrument.unit}`;
  const operationalStatus = instrument.operational_status === "Bloqueado"
    ? <Badge variant="destructive">Bloqueado</Badge>
    : <span>{instrument.operational_status ?? "Não informado"}</span>;

  return (
    <TableRow className="[&_td]:py-3">
      <TableCell className="pl-4 align-top whitespace-normal wrap-anywhere lg:align-middle">
        <Link href={detail} className="font-mono text-xs font-semibold text-primary hover:underline">
          {instrument.tag}
        </Link>
        <div className="mt-1.5 space-y-1 text-xs text-muted-foreground lg:hidden">
          <p className="text-sm font-semibold text-foreground">{instrument.description}</p>
          <p>{instrument.variable} · {range}</p>
          <p>{[instrument.area, instrument.location].filter(Boolean).join(" · ")}</p>
          <p>Próxima calibração · {dueDate}</p>
          <InstrumentStatusBadge status={status} />
          <div>{operationalStatus}</div>
          {instrument.last_result && <p>Último resultado · {instrument.last_result}</p>}
        </div>
      </TableCell>
      <TableCell className="hidden whitespace-normal wrap-anywhere lg:table-cell">
        <p className="font-semibold">{instrument.description}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{instrument.variable} · {range}</p>
      </TableCell>
      <TableCell className="hidden whitespace-normal wrap-anywhere lg:table-cell">
        <p>{instrument.area}</p>
        {instrument.location && <p className="mt-0.5 text-xs text-muted-foreground">{instrument.location}</p>}
      </TableCell>
      <TableCell className="hidden tabular-nums lg:table-cell">{dueDate}</TableCell>
      <TableCell className="hidden whitespace-normal wrap-anywhere lg:table-cell">
        <InstrumentStatusBadge status={status} />
        <div className="mt-1 text-xs text-muted-foreground">{operationalStatus}</div>
        {instrument.last_result && <p className="mt-0.5 text-xs text-muted-foreground">{instrument.last_result}</p>}
      </TableCell>
      <TableCell className="pr-4 align-top lg:align-middle">
        <div className="flex flex-wrap justify-end gap-1">
          <Button
            render={<Link href={detail} />}
            variant="secondary"
            size="sm"
            className="text-primary"
            aria-label={`Ver instrumento ${instrument.tag}`}
          >
            Abrir <ArrowRight aria-hidden="true" />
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
              <DeleteInstrumentButton id={instrument.id} tag={instrument.tag} />
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
