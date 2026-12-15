import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Field<Key extends string> = { key: Key; label: string; required: boolean };
type Mapping<Key extends string> = Partial<Record<Key, number>>;

type Props<Key extends string> = {
  fields: readonly Field<Key>[];
  headers: string[];
  mapping: Mapping<Key>;
  onChange: (value: Mapping<Key>) => void;
};

export function ImportColumnMapping<Key extends string>({ fields, headers, mapping, onChange }: Props<Key>) {
  const required = fields.filter((field) => field.required);
  const optional = fields.filter((field) => !field.required);

  function renderFields(columns: readonly Field<Key>[]) {
    return columns.map(({ key, label, required }) => (
      <label key={key} className="space-y-1 text-sm font-medium">
        <span className="block">{label}{required ? " *" : ""}</span>
        <NativeSelect value={mapping[key] ?? ""} className="w-full [&>select]:h-10"
          onChange={(event) => {
            const next = { ...mapping };
            if (event.target.value === "") delete next[key];
            else next[key] = Number(event.target.value);
            onChange(next);
          }}>
          <NativeSelectOption value="">{required ? "Selecione a coluna" : "Ignorar campo"}</NativeSelectOption>
          {headers.map((header, index) => <NativeSelectOption key={index} value={index}>{index + 1} · {header || "Sem título"}</NativeSelectOption>)}
        </NativeSelect>
      </label>
    ));
  }

  const grid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <>
      <div className={grid}>{renderFields(required)}</div>
      {optional.length > 0 && (
        <Collapsible className="rounded-md border border-border p-3">
          <CollapsibleTrigger render={<Button type="button" variant="ghost" className="group w-full justify-start" />}>
            <ChevronDown aria-hidden="true" className="motion-safe:transition-transform group-aria-expanded:rotate-180" />
            Campos opcionais
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className={"mt-3 " + grid}>
            {renderFields(optional)}
          </CollapsibleContent>
        </Collapsible>
      )}
    </>
  );
}
