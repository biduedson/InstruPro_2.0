import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import { markAlertRead } from "../_actions/alert-actions";
import {
  alertLabels,
  deliveryLabels,
  failureLabels,
  type AlertDelivery,
} from "../_lib/alert-data";

export function AlertDeliveryTable({
  items,
  history,
}: {
  items: AlertDelivery[];
  history: boolean;
}) {
  return (
    <Card>
      <CardContent>
        <Table
          aria-label={
            history ? "Entregas da unidade" : "Minha caixa de alertas"
          }
        >
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Instrumento</TableHead>
              <TableHead scope="col">Alerta</TableHead>
              <TableHead scope="col">Vencimento</TableHead>
              <TableHead scope="col">Gerado em</TableHead>
              {history ? (
                <>
                  <TableHead scope="col">Destinatário / canal</TableHead>
                  <TableHead scope="col">Entrega</TableHead>
                </>
              ) : (
                <TableHead scope="col">Leitura</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  {item.instrument_id ? (
                    <Link
                      href={"/instrumentos/" + item.instrument_id}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {item.instrument_tag}
                    </Link>
                  ) : (
                    item.instrument_tag
                  )}
                </TableCell>
                <TableCell>{alertLabels[item.stage]}</TableCell>
                <TableCell>{formatDateLabel(item.due_on)}</TableCell>
                <TableCell>{formatDateLabel(item.alert_on)}</TableCell>
                {history ? (
                  <>
                    <TableCell>
                      {item.recipient_label}
                      <div className="text-xs text-muted-foreground">
                        {item.channel === "email" ? "E-mail" : "CalibSys"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.state === "failed" ? "destructive" : "outline"
                        }
                      >
                        {deliveryLabels[item.state]}
                      </Badge>
                      {item.channel === "email" && (
                        <div className="text-xs text-muted-foreground">
                          {item.attempts} tentativa(s)
                        </div>
                      )}
                      {item.failure_code && (
                        <div className="text-xs text-muted-foreground">
                          {failureLabels[item.failure_code] ??
                            item.failure_code}
                        </div>
                      )}
                    </TableCell>
                  </>
                ) : (
                  <TableCell>
                    {item.read_at ? (
                      <Badge variant="secondary">Lido</Badge>
                    ) : (
                      <form action={markAlertRead.bind(null, item.id)}>
                        <Button type="submit" variant="outline" size="sm">
                          <Check aria-hidden="true" /> Marcar como lido
                        </Button>
                      </form>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
