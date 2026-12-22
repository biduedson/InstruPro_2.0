import { Card, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { ReactNode } from "react";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import {
  formatDeviceMeasurement,
  formatDeviceTime,
  QUALITY_LABELS,
  ROLE_LABELS,
  SIMULATOR_PRESETS,
  type SimulatorProfile,
} from "../_lib/device-workspace";

const statuses = {
  disconnected: { label: "Desconectado", style: "text-muted-foreground" },
  connected: {
    label: "Conectado",
    style: "border-success/30 bg-success-soft text-success",
  },
  failed: {
    label: "Falha de comunicação",
    style: "border-danger/30 bg-danger-soft text-danger",
  },
};

type Props = {
  selected?: SimulatorProfile;
  status: keyof typeof statuses;
  reading: DeviceReading | null;
  children: ReactNode;
};

export function DeviceMonitor({ selected, status, reading, children }: Props) {
  const state = statuses[status];
  const stability =
    reading?.quality === "valid"
      ? "Estável"
      : reading?.quality === "unstable"
        ? "Instável"
        : "—";
  return (
    <Card
      role="region"
      className="px-4"
      aria-labelledby="device-monitor-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardTitle>
          <h2 id="device-monitor-heading">Conexão e última leitura</h2>
        </CardTitle>
        {selected && (
          <Badge role="status" variant="outline" className={state.style}>
            {state.label}
          </Badge>
        )}
      </div>
      {selected ? (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Fonte</dt>
            <dd>Simulador interno · {selected.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Grandeza e papel</dt>
            <dd>
              {SIMULATOR_PRESETS[selected.preset].quantity} ·{" "}
              {ROLE_LABELS[selected.role]}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Original</dt>
            <dd>{formatDeviceMeasurement(reading?.original ?? null)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Normalizada</dt>
            <dd>{formatDeviceMeasurement(reading?.normalized ?? null)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Última comunicação</dt>
            <dd>
              {reading ? (
                <time dateTime={reading.received_at}>
                  {formatDeviceTime(reading.received_at)}
                </time>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Horário do dispositivo</dt>
            <dd>
              {reading?.device_at ? (
                <time dateTime={reading.device_at}>
                  {formatDeviceTime(reading.device_at)}
                </time>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Estabilidade</dt>
            <dd>{stability}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Qualidade</dt>
            <dd>{reading ? QUALITY_LABELS[reading.quality] : "—"}</dd>
          </div>
        </dl>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              Cadastre um simulador para testar a conexão.
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      {children}
    </Card>
  );
}
