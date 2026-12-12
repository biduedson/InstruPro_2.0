import { Button } from "@/components/ui/button";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import type { Certificate } from "../_lib/certificate-data";

type Props = {
  certificates: Certificate[];
  selectedId: string;
  onSelect: (id: string) => void;
};

export function CertificateSelector({ certificates, selectedId, onSelect }: Props) {
  return (
    <section className="dashboard-panel no-print">
      <div className="dashboard-panel-head">
        <div><h2 className="flex items-center gap-2"><FileCheck2 size={16} className="text-primary" aria-hidden="true" />Selecionar certificado</h2><p>{certificates.length} calibrações registradas.</p></div>
      </div>
      <select
        aria-label="Selecionar certificado"
        value={selectedId}
        onChange={(event) => onSelect(event.target.value)}
        className="mt-4 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="">Selecione um certificado</option>
        {certificates.map((item) => (
          <option key={item.id} value={item.id}>{item.certificate_number} · {item.snapshot.tag}</option>
        ))}
      </select>
      {certificates.some((c) => c.id === selectedId) && (
        <Button type="button" variant="outline" className="mt-3" onClick={() => onSelect("")}>
          <ArrowLeft aria-hidden="true" />
          Ver todos os certificados
        </Button>
      )}
    </section>
  );
}
