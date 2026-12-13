import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CertificateChoice } from "../_lib/certificate-access-data";
import { formatDateLabel } from "@/types/calibration";

type Props = {
  certificates: CertificateChoice[];
  onSelect: (id: string) => void;
};

export function CertificateList({ certificates, onSelect }: Props) {
  return (
    <section className="dashboard-table-section">
      <div className="dashboard-panel-head">
        <h2 className="flex items-center gap-2"><FileCheck2 size={16} className="text-primary" aria-hidden="true" />Certificados disponíveis <span className="dashboard-count">{certificates.length} registros</span></h2>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Certificado</th><th>TAG</th><th>Variável</th><th>Data</th>
                <th>Executante</th><th>Resultado</th><th><span className="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody>
              {certificates.map((certificate) => {
                const approved = certificate.result === "Aprovado";
                return (
                  <tr key={certificate.id}>
                    <td>{certificate.certificate_number}</td>
                    <td>{certificate.snapshot.tag}</td>
                    <td>{certificate.snapshot.variable}</td>
                    <td>{formatDateLabel(certificate.execution_date)}</td>
                    <td>{certificate.technician}</td>
                    <td><span className={`dashboard-status ${approved ? "dashboard-status-success" : "dashboard-status-danger"}`}>{certificate.result}</span></td>
                    <td>
                      <Button type="button" variant="ghost" size="sm" onClick={() => onSelect(certificate.id)}>
                        <FileCheck2 aria-hidden="true" /> Visualizar
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="dashboard-table-foot"><span>Selecione um certificado para abrir o documento.</span><span>{certificates.length} resultados</span></div>
      </div>
    </section>
  );
}
