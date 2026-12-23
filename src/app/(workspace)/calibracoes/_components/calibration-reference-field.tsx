import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import Link from "next/link";
import type { ReferenceChoice } from "../_lib/reference-choice";

type Props = {
  value: string;
  date: string;
  choices: ReferenceChoice[] | null;
  onChange: (id: string) => void;
};

export function CalibrationReferenceField({
  value,
  choices,
  date,
  onChange,
}: Props) {
  const selectedAvailable =
    !value || choices?.some((option) => option.id === value);

  return (
    <Field className="gap-2 sm:col-span-2 lg:col-span-3">
      <FieldLabel htmlFor="calibration-reference">
        Certificado de referência cadastrado
      </FieldLabel>
      <NativeSelect
        id="calibration-reference"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby="calibration-reference-hint"
        className="w-full"
      >
        <NativeSelectOption value="">
          Informar padrão em texto livre
        </NativeSelectOption>
        {!selectedAvailable && (
          <NativeSelectOption value={value} disabled>
            Revisão selecionada indisponível
          </NativeSelectOption>
        )}
        {choices?.map((option) => (
          <NativeSelectOption key={option.id} value={option.id}>
            {option.standard.code} · {option.certificate_number} · rev.{" "}
            {option.revision} ({option.issuer})
            {date > option.valid_until
              ? " · Vencido: requer justificativa"
              : ""}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p
        id="calibration-reference-hint"
        className="text-xs text-muted-foreground"
      >
        {choices === null
          ? "Não foi possível carregar os certificados cadastrados."
          : choices.length === 0
            ? "Nenhuma revisão compatível com o instrumento e a data selecionados."
            : "A lista mostra revisões que cobrem toda a faixa na unidade do instrumento."}{" "}
        <Link href="/padroes" className="underline">
          Consultar padrões
        </Link>
      </p>
      {!selectedAvailable && (
        <Alert variant="destructive">
          <AlertDescription>
            Escolha outra revisão ou use o registro em texto livre.
          </AlertDescription>
        </Alert>
      )}
    </Field>
  );
}
