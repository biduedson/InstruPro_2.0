import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import { markAlertRead } from "../_actions/alert-actions";
import { alertLabels, deliveryLabels, failureLabels, type AlertDelivery } from "../_lib/alert-data";

export function AlertDeliveryTable({ items, history }: { items: AlertDelivery[]; history: boolean }) {
  return (
    <div className="dashboard-table-frame"><div className="dashboard-table-scroll">
      <table className="dashboard-table">
        <thead><tr>
          <th scope="col">Instrumento</th><th scope="col">Alerta</th><th scope="col">Vencimento</th><th scope="col">Gerado em</th>
          {history ? <><th scope="col">Destinatário / canal</th><th scope="col">Entrega</th></> : <th scope="col">Leitura</th>}
        </tr></thead>
        <tbody>
          {items.map((item) => <tr key={item.id}>
            <td>{item.instrument_id ? <Link href={"/instrumentos/" + item.instrument_id} className="dashboard-tag">
              {item.instrument_tag}
            </Link> : item.instrument_tag}</td>
            <td>{alertLabels[item.stage]}</td><td>{formatDateLabel(item.due_on)}</td><td>{formatDateLabel(item.alert_on)}</td>
            {history ? <>
              <td>{item.recipient_label}<div className="text-xs text-muted-foreground">{item.channel === "email" ? "E-mail" : "CalibSys"}</div></td>
              <td>{deliveryLabels[item.state]}
                {item.channel === "email" && <div className="text-xs text-muted-foreground">{item.attempts} tentativa(s)</div>}
                {item.failure_code && <div className="text-xs text-muted-foreground">{failureLabels[item.failure_code] ?? item.failure_code}</div>}
              </td>
            </> : <td>{item.read_at ? "Lido" : <form action={markAlertRead.bind(null, item.id)}>
              <Button type="submit" variant="outline" size="sm"><Check aria-hidden="true" /> Marcar como lido</Button>
            </form>}</td>}
          </tr>)}
        </tbody>
      </table>
    </div></div>
  );
}
