import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { CertificateChoice } from "../_lib/certificate-access-data";

type Props = {
  certificates: CertificateChoice[];
  selectedId: string;
  hasCertificate: boolean;
  onSelect: (id: string) => void;
};

export function CertificateSelector({
  certificates,
  selectedId,
  hasCertificate,
  onSelect,
}: Props) {
  return (
    <Card className="no-print flex-row flex-wrap items-end px-4">
      <Field className="min-w-0 flex-1 basis-full gap-2 sm:max-w-lg sm:basis-auto">
        <FieldLabel htmlFor="certificate-choice">
          Selecionar certificado
        </FieldLabel>
        <NativeSelect
          id="certificate-choice"
          value={selectedId}
          onChange={(event) => onSelect(event.target.value)}
          className="w-full"
        >
          <NativeSelectOption value="">
            Selecione um certificado
          </NativeSelectOption>
          {certificates.map((item) => (
            <NativeSelectOption key={item.id} value={item.id}>
              {item.certificate_number} · {item.snapshot.tag}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {hasCertificate && (
        <Button type="button" variant="ghost" onClick={() => onSelect("")}>
          <ArrowLeft aria-hidden="true" />
          Todos os certificados
        </Button>
      )}
    </Card>
  );
}
