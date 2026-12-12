import { EVENT_LABELS, formatDeviceTime, type DeviceEvent } from "../_lib/device-workspace";

type Props = { events: DeviceEvent[] };

export function DeviceHistory({ events }: Props) {
  return (
    <section className="dashboard-table-section" aria-labelledby="device-history-heading">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="device-history-heading">Histórico de conexões</h2>
          <p>Últimos 100 eventos da sua conta neste navegador.</p>
        </div>
      </div>
      {events.length ? (
        <div className="dashboard-table-frame">
          <div className="dashboard-table-scroll">
            <table className="dashboard-table">
              <thead><tr><th scope="col">Horário</th><th scope="col">Simulador</th><th scope="col">Evento</th><th scope="col">Detalhe</th></tr></thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td><time dateTime={event.at}>{formatDeviceTime(event.at)}</time></td>
                    <td title={event.deviceId}>{event.device}</td>
                    <td>{EVENT_LABELS[event.kind]}</td>
                    <td>{event.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : <div className="dashboard-empty">Nenhuma conexão, falha ou descarte registrado.</div>}
    </section>
  );
}
