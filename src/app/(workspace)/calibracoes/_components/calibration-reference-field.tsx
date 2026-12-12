import Link from "next/link";
import type { ReferenceChoice } from "../_lib/reference-choice";

type Props = {
  value: string;
  date: string;
  choices: ReferenceChoice[] | null;
  onChange: (id: string) => void;
};

export function CalibrationReferenceField({ value, choices, date, onChange }: Props) {
  const selectedAvailable = !value || choices?.some((option) => option.id === value);

  return (
    <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
      <label htmlFor="calibration-reference" className="text-xs font-medium text-muted-foreground">
        Certificado de referência cadastrado
      </label>
      <select id="calibration-reference" value={value} onChange={(event) => onChange(event.target.value)}
        aria-describedby="calibration-reference-hint"
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
        <option value="">Informar padrão em texto livre</option>
        {!selectedAvailable && <option value={value} disabled>Revisão selecionada indisponível</option>}
        {choices?.map((option) => (
          <option key={option.id} value={option.id}>
            {option.standard.code} · {option.certificate_number} · rev. {option.revision} ({option.issuer}){date > option.valid_until ? " · Vencido: requer justificativa" : ""}
          </option>
        ))}
      </select>
      <p id="calibration-reference-hint" className="text-xs text-muted-foreground">
        {choices === null ? "Não foi possível carregar os certificados cadastrados."
          : choices.length === 0 ? "Nenhuma revisão compatível com o instrumento e a data selecionados."
          : "A lista mostra revisões que cobrem toda a faixa na unidade do instrumento."}
        {" "}<Link href="/padroes" className="underline">Consultar padrões</Link>
      </p>
      {!selectedAvailable && <p role="alert" className="text-sm text-danger">Escolha outra revisão ou use o registro em texto livre.</p>}
    </div>
  );
}
