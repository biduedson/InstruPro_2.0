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
        <select value={mapping[key] ?? ""} className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm"
          onChange={(event) => {
            const next = { ...mapping };
            if (event.target.value === "") delete next[key];
            else next[key] = Number(event.target.value);
            onChange(next);
          }}>
          <option value="">{required ? "Selecione a coluna" : "Ignorar campo"}</option>
          {headers.map((header, index) => <option key={index} value={index}>{index + 1} · {header || "Sem título"}</option>)}
        </select>
      </label>
    ));
  }

  const grid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <>
      <div className={grid}>{renderFields(required)}</div>
      {optional.length > 0 && <details className="rounded-md border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Campos opcionais</summary>
        <div className={"mt-3 " + grid}>{renderFields(optional)}</div>
      </details>}
    </>
  );
}
