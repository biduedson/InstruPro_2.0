import Link from "next/link";
import { workspaceHref } from "@/lib/workspace-modules";
import { ArrowRight, ArrowUpRight, CalendarDays, CheckCheck, Clock3, Gauge, Layers, Thermometer, TriangleAlert, Waves, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateLabel, getCalibrationStatus, type Instrument } from "@/types/calibration";

const variableIcons: Record<string, LucideIcon> = {
  Pressão: Gauge,
  Temperatura: Thermometer,
  Vazão: Waves,
  Nível: Layers,
};

const statusClasses = {
  "Em dia": "bg-success-soft text-success",
  "Próximo do vencimento": "bg-warning-soft text-warning",
  Vencido: "bg-danger-soft text-danger",
  "Sem calibração": "bg-muted text-muted-foreground",
  Reprovado: "bg-danger-soft text-danger",
} as const;

function VariableLabel({ variable }: { variable: string }) {
  const Icon = variableIcons[variable] ?? Gauge;
  return <span className="inline-flex items-center gap-1.5"><Icon size={14} aria-hidden="true" />{variable}</span>;
}

function StatusBadge({ instrument, today }: { instrument: Instrument; today: string }) {
  const status = getCalibrationStatus(instrument, today);
  return (
    <Badge variant="secondary" className={statusClasses[status]}>
      <i className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {status === "Próximo do vencimento" ? "A vencer" : status}
    </Badge>
  );
}

export function UpcomingCalibrations({
  instruments,
  scope,
  today,
}: {
  instruments: Instrument[];
  scope: string | null;
  today: string;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader className="max-sm:has-data-[slot=card-action]:grid-cols-1">
        <CardTitle>
          <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold">
            Próximas calibrações
            <span className="text-xs font-medium text-muted-foreground">{instruments.length} instrumentos</span>
          </h2>
        </CardTitle>
        <CardAction className="max-sm:col-start-1 max-sm:row-start-2 max-sm:justify-self-start">
          <Button variant="link" size="sm" className="px-0" render={<Link href={workspaceHref("/planejamento", scope)} />}>
            Ver todos <ArrowRight aria-hidden="true" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-0">
        <Table className="min-w-[34rem]">
          <TableHeader className="bg-muted/60">
            <TableRow>
              <TableHead className="pl-4">Instrumento</TableHead>
              <TableHead>Variável</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {instruments.map((instrument) => (
              <TableRow key={instrument.id}>
                <TableCell className="max-w-64 pl-4 whitespace-normal">
                  <Link href={workspaceHref(`/instrumentos?q=${encodeURIComponent(instrument.tag)}`, scope)} className="font-mono text-xs font-semibold text-primary hover:underline">
                    {instrument.tag}
                  </Link>
                  <div className="mt-0.5 text-xs text-muted-foreground">{instrument.description}</div>
                </TableCell>
                <TableCell><VariableLabel variable={instrument.variable} /></TableCell>
                <TableCell>{formatDateLabel(instrument.next_calibration)}</TableCell>
                <TableCell><StatusBadge instrument={instrument} today={today} /></TableCell>
                <TableCell className="pr-4 text-right">
                  <Button variant="ghost" size="icon-sm"
                    aria-label={`Calibrar ${instrument.tag}`} title={`Calibrar ${instrument.tag}`}
                    render={<Link href={workspaceHref(`/calibracoes?tag=${encodeURIComponent(instrument.tag)}`, scope)} />}>
                    <ArrowUpRight aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!instruments.length && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma calibração programada.</p>}
      </CardContent>
      <CardFooter className="mt-auto flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>Ordenado por data de vencimento</span>
        <span>Atualizado hoje</span>
      </CardFooter>
    </Card>
  );
}

export function AttentionAlerts({
  instruments,
  scope,
  today,
  alertCount,
}: {
  instruments: Instrument[];
  scope: string | null;
  today: string;
  alertCount: number;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle><h2 className="font-bold">Central de atenção</h2></CardTitle>
        <CardAction><Badge variant="destructive">{alertCount} alertas</Badge></CardAction>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {instruments.map((instrument) => {
          const overdue = ["Vencido", "Reprovado"].includes(getCalibrationStatus(instrument, today));
          return (
            <Link href={workspaceHref(`/instrumentos?q=${encodeURIComponent(instrument.tag)}`, scope)} key={instrument.id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-md py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              <span className={`grid size-8 place-items-center rounded-lg ${overdue ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"}`}>
                {overdue ? <TriangleAlert size={16} aria-hidden="true" /> : <Clock3 size={16} aria-hidden="true" />}
              </span>
              <div className="min-w-0 space-y-0.5">
                <h3 className="font-semibold">{overdue ? "Calibração vencida" : "Vencimento próximo"} · {instrument.tag}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{instrument.description}<br />{instrument.area}</p>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays size={12} aria-hidden="true" />{formatDateLabel(instrument.next_calibration)}
                </span>
              </div>
              <ArrowUpRight size={14} className="mt-1 text-muted-foreground" aria-hidden="true" />
            </Link>
          );
        })}
        {!instruments.length && <p className="flex items-center gap-2 py-6 text-muted-foreground">
          <CheckCheck size={18} aria-hidden="true" />Nenhuma pendência no momento.
        </p>}
      </CardContent>
      <CardFooter className="mt-auto">
        <Button variant="link" size="sm" className="px-0" render={<Link href={workspaceHref("/planejamento", scope)} />}>
          Acompanhar planejamento <ArrowRight aria-hidden="true" />
        </Button>
      </CardFooter>
    </Card>
  );
}
