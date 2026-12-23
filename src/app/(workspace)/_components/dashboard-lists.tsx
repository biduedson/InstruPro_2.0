import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { workspaceHref } from "@/lib/workspace-modules";
import {
  formatDateLabel,
  getCalibrationStatus,
  type Instrument,
} from "@/types/calibration";

const statusClasses = {
  "Em dia": "bg-success-soft text-success",
  "Próximo do vencimento": "bg-warning-soft text-warning",
  Vencido: "bg-danger-soft text-danger",
  "Sem calibração": "bg-muted text-muted-foreground",
  Reprovado: "bg-danger-soft text-danger",
} as const;

type ListProps = { instruments: Instrument[]; scope: string | null };

function StatusBadge({
  instrument,
  today,
}: {
  instrument: Instrument;
  today: string;
}) {
  const status = getCalibrationStatus(instrument, today);
  return (
    <Badge variant="secondary" className={statusClasses[status]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {status === "Próximo do vencimento" ? "A vencer" : status}
    </Badge>
  );
}

export function UpcomingCalibrations({ instruments, scope }: ListProps) {
  const groups = new Map<
    string,
    { date: string; area: string; count: number }
  >();
  for (const instrument of instruments) {
    const date = instrument.next_calibration;
    if (!date) continue;
    const area = instrument.area.trim() || "Área não informada";
    const key = JSON.stringify([date, area]);
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { date, area, count: 1 });
  }

  return (
    <Card className="min-w-0 bg-sidebar text-sidebar-foreground ring-sidebar-border">
      <CardHeader>
        <span className="flex items-center gap-2 font-mono text-xs uppercase text-sidebar-muted">
          <CalendarDays aria-hidden="true" className="size-4" /> Planejamento
        </span>
        <CardTitle>
          <h2 className="mt-2 text-xl font-extrabold tracking-tight">
            Próximos 7 dias
          </h2>
        </CardTitle>
        <CardDescription className="text-sidebar-muted">
          Vencimentos programados por área
        </CardDescription>
      </CardHeader>
      <CardContent>
        {groups.size ? (
          <ul className="grid gap-2">
            {[...groups].map(([key, { date, area, count }]) => (
              <li key={key}>
                <Link
                  href={workspaceHref("/planejamento", scope)}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent p-2 text-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <time
                    dateTime={date}
                    className="shrink-0 rounded bg-sidebar px-2 py-1 font-mono text-xs"
                  >
                    {formatDateLabel(date)}
                  </time>
                  <span className="min-w-0 flex-1 wrap-break-word font-semibold">
                    {area}
                  </span>
                  <span className="shrink-0 text-xs text-sidebar-muted">
                    {count} {count === 1 ? "item" : "itens"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-sidebar-muted">
            Nenhum vencimento previsto no período.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function AttentionAlerts({
  instruments,
  scope,
  today,
  alertCount,
}: ListProps & { today: string; alertCount: number }) {
  const planningHref = workspaceHref("/planejamento", scope);
  const instrumentHref = (tag: string) =>
    workspaceHref(`/instrumentos?q=${encodeURIComponent(tag)}`, scope);

  return (
    <Card className="min-w-0">
      <CardHeader className="max-md:has-data-[slot=card-action]:grid-cols-1">
        <CardTitle>
          <h2 className="text-lg font-extrabold tracking-tight">
            Calibrações que exigem atenção
          </h2>
        </CardTitle>
        <CardDescription>
          Vencidos, reprovados e próximos do vencimento
        </CardDescription>
        <CardAction className="hidden md:block">
          <Button variant="outline" render={<Link href={planningHref} />}>
            Ver planejamento <ArrowRight aria-hidden="true" />
          </Button>
        </CardAction>
      </CardHeader>
      {instruments.length ? (
        <>
          <CardContent className="hidden min-w-0 px-0 md:block">
            <Table className="min-w-[28rem]">
              <TableHeader className="bg-muted/60">
                <TableRow>
                  <TableHead className="pl-4">TAG</TableHead>
                  <TableHead>Instrumento</TableHead>
                  <TableHead>Área</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {instruments.map((instrument) => (
                  <TableRow key={instrument.id}>
                    <TableCell className="pl-4">
                      <Link
                        href={instrumentHref(instrument.tag)}
                        className="font-mono font-semibold text-primary hover:underline"
                      >
                        {instrument.tag}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-56 whitespace-normal font-semibold">
                      {instrument.description}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {instrument.area || "—"}
                    </TableCell>
                    <TableCell>
                      {formatDateLabel(instrument.next_calibration)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge instrument={instrument} today={today} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
          <CardContent className="px-0 md:hidden">
            <ul className="divide-y border-y">
              {instruments.map((instrument) => (
                <li key={instrument.id}>
                  <Link
                    href={instrumentHref(instrument.tag)}
                    className="flex min-h-11 items-center justify-between gap-2 px-4 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <div className="min-w-0 wrap-break-word">
                      <p className="font-mono text-xs font-semibold text-primary">
                        {instrument.tag}
                      </p>
                      <p className="my-0.5 text-sm font-semibold">
                        {instrument.description}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateLabel(instrument.next_calibration)}
                      </p>
                    </div>
                    <StatusBadge instrument={instrument} today={today} />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
          <CardFooter className="mt-auto flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Exibindo {instruments.length} de {alertCount}{" "}
              {alertCount === 1 ? "item" : "itens"}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              render={
                <Link aria-label="Ver planejamento" href={planningHref} />
              }
            >
              <ArrowRight aria-hidden="true" />
            </Button>
          </CardFooter>
        </>
      ) : (
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Nenhuma pendência no momento.
          </p>
        </CardContent>
      )}
    </Card>
  );
}
