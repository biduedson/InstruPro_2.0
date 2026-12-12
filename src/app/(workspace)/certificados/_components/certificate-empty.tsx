import Link from "next/link";
import { Plus, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CertificateEmpty({ workspaceUnitId }: { workspaceUnitId?: string }) {
  return (
    <div className="certificate-empty-state">
      <FileCheck2 className="certificate-empty-icon" size={35} strokeWidth={1.8} aria-hidden="true" />
      <h2>Seus certificados aparecerão aqui</h2>
      <p>Registre uma calibração para gerar o primeiro certificado.</p>
      <Button className="mt-2" render={<Link href={workspaceUnitId ? "/calibracoes?unidade=" + workspaceUnitId : "/calibracoes"} />}><Plus aria-hidden="true" /> Nova calibração</Button>
    </div>
  );
}
