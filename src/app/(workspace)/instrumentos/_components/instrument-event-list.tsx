import type { InstrumentEvent } from "../_lib/instrument-events";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MaintenanceForm } from "./maintenance-form";

const titles: Record<InstrumentEvent["kind"], string> = {
  created: "Cadastro do instrumento",
  moved: "Movimentação",
  replaced: "Identificação do equipamento alterada",
  range_changed: "Parâmetros de medição alterados",
  state_changed: "Mudança de estado operacional",
  maintenance: "Manutenção",
  updated: "Cadastro atualizado",
  deleted: "Instrumento excluído",
  transferred: "Transferência para o inventário da unidade",
};

const labels: Record<string, string> = {
  plant: "Planta",
  area: "Área / setor",
  location: "Localização",
  manufacturer: "Fabricante",
  model: "Modelo",
  serial_number: "Número de série",
  variable: "Variável",
  range_min: "Faixa mínima",
  range_max: "Faixa máxima",
  unit: "Unidade",
  resolution: "Resolução",
  operational_status: "Estado operacional",
  tag: "TAG",
  kks: "KKS",
  description: "Descrição",
  responsible: "Responsável",
  criticality: "Criticidade",
  tolerance: "Tolerância (%)",
  frequency_months: "Periodicidade (meses)",
  output_signal: "Sinal de saída",
  technician: "Técnico de calibração",
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function displayValue(value: string | number | null): string {
  if (value === null || value === "") return "Não informado";
  return typeof value === "number"
    ? value.toLocaleString("pt-BR", { maximumSignificantDigits: 17 })
    : value;
}

type Props = {
  instrumentId: string;
  events: InstrumentEvent[] | null;
  canEdit: boolean;
};

export function InstrumentEventList({ instrumentId, events, canEdit }: Props) {
  return (
    <Card aria-labelledby="instrument-event-heading">
      <CardHeader>
        <CardTitle>
          <h2 id="instrument-event-heading" className="font-semibold">
            Histórico do instrumento
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {canEdit && <MaintenanceForm instrumentId={instrumentId} />}
        {events === null && (
          <Alert variant="destructive">
            <AlertDescription>
              Não foi possível carregar o histórico.
            </AlertDescription>
          </Alert>
        )}
        {events?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum evento registrado.
          </p>
        )}
        {!!events?.length && (
          <ol className="space-y-3">
            {events.map((event) => (
              <li
                key={event.id}
                className="rounded-md border border-border p-3 text-sm"
              >
                <p className="font-medium">{titles[event.kind]}</p>
                <p className="text-xs text-muted-foreground">
                  <time dateTime={event.occurred_at}>
                    {dateFormat.format(new Date(event.occurred_at))}
                  </time>
                  {" · "}
                  {event.actor_name ||
                    (event.actor_id ? "Conta do workspace" : "Sistema")}
                  {event.actor_id && (
                    <span title={event.actor_id}>
                      {" "}
                      · {event.actor_id.slice(0, 8)}
                    </span>
                  )}
                </p>
                {event.note && (
                  <p className="mt-2 whitespace-pre-wrap break-words">
                    {event.note}
                  </p>
                )}
                {!!event.changes.length && (
                  <dl className="mt-2 space-y-1">
                    {event.changes.map(({ field, before, after }) => (
                      <div key={field}>
                        <dt className="inline font-medium">
                          {labels[field] ?? field}{" "}
                        </dt>
                        <dd className="inline text-muted-foreground">
                          {displayValue(before)} → {displayValue(after)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
