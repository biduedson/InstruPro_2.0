import { FIELD_KEYS, INVENTORY_FIELDS, type PreviewRow } from "../_lib/inventory-preview";

type Props = { rows: PreviewRow[] };

export function InventoryPreview({ rows }: Props) {
  const valid = rows.filter((row) => row.status === "valid").length;
  return (
    <section className="dashboard-table-section" aria-labelledby="inventory-preview-label">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="inventory-preview-label">Resultado da prévia</h2>
          <p role="status">{valid} válidas · {rows.length - valid} com pendências</p>
        </div>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead>
              <tr><th scope="col">Linha</th><th scope="col">Tag</th><th scope="col">Descrição</th><th scope="col">Validação</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const data = row.status === "valid" ? row.instrument : row.source;
                return (
                  <tr key={row.line}>
                    <td>{row.line}</td>
                    <td>{row.tag || "—"}</td>
                    <td>{String(data.description ?? "—")}</td>
                    <td>
                      {row.status === "invalid"
                        ? <ul className="list-disc space-y-1 pl-4 text-danger">{row.errors.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
                        : <span className="dashboard-status dashboard-status-success">Válida</span>}
                      <details className="mt-2">
                        <summary className="cursor-pointer">Ver dados da linha {row.line}</summary>
                        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                          {FIELD_KEYS.filter((key) => data[key] != null && data[key] !== "").map((key) => {
                            const value = data[key];
                            return (
                              <div key={key}>
                                <dt className="text-muted-foreground">{INVENTORY_FIELDS[key].label}</dt>
                                <dd className="whitespace-pre-wrap break-words">{value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : String(value)}</dd>
                              </div>
                            );
                          })}
                        </dl>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
