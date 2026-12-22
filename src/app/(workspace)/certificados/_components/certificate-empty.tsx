import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import Link from "next/link";
import { Plus, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CertificateEmpty({
  workspaceUnitId,
}: {
  workspaceUnitId?: string;
}) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileCheck2 aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>Seus certificados aparecerão aqui</h2>
        </EmptyTitle>
        <EmptyDescription>
          Registre uma calibração para gerar o primeiro certificado.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          render={
            <Link
              href={
                workspaceUnitId
                  ? "/calibracoes?unidade=" + workspaceUnitId
                  : "/calibracoes"
              }
            />
          }
        >
          <Plus aria-hidden="true" /> Nova calibração
        </Button>
      </EmptyContent>
    </Empty>
  );
}
