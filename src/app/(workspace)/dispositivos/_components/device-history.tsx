import {
  Card,
  CardContent,
  CardDescription,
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
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  EVENT_LABELS,
  formatDeviceTime,
  type DeviceEvent,
} from "../_lib/device-workspace";

type Props = { events: DeviceEvent[] };

export function DeviceHistory({ events }: Props) {
  return (
    <Card role="region" aria-labelledby="device-history-heading">
      <CardHeader>
        <CardTitle>
          <h2 id="device-history-heading">Histórico de conexões</h2>
        </CardTitle>
        <CardDescription>
          Últimos 100 eventos da sua conta neste navegador.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {events.length ? (
          <Table aria-labelledby="device-history-heading">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Horário</TableHead>
                <TableHead scope="col">Simulador</TableHead>
                <TableHead scope="col">Evento</TableHead>
                <TableHead scope="col">Detalhe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((event) => (
                <TableRow key={event.id}>
                  <TableCell>
                    <time dateTime={event.at}>
                      {formatDeviceTime(event.at)}
                    </time>
                  </TableCell>
                  <TableCell title={event.deviceId}>{event.device}</TableCell>
                  <TableCell>{EVENT_LABELS[event.kind]}</TableCell>
                  <TableCell>{event.detail}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                Nenhuma conexão, falha ou descarte registrado.
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
    </Card>
  );
}
