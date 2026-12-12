type Source = { label: string; url: string };
type Equipment = { name: string; description: string; sources: Source[] };
export type EquipmentGroup = { title: string; models: Equipment[] };

function searchKey(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
}

export function parseEquipmentCatalog(markdown: string): EquipmentGroup[] {
  const groups: EquipmentGroup[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (line === "## Prioridade de implementação") break;
    if (line.startsWith("## ")) {
      groups.push({ title: line.slice(3), models: [] });
      continue;
    }
    const entry = /^- \*\*(.+?)\*\* — (.+)$/.exec(line);
    const group = groups.at(-1);
    if (!entry || !group) continue;
    const [, name, text] = entry;
    const linkPattern = /\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
    const sources = Array.from(text.matchAll(linkPattern), ([, label, url]) => ({ label, url }));
    const description = text.slice(0, text.search(linkPattern)).trim();
    if (!description || !sources.length) throw new Error("Referência de equipamento sem descrição ou fonte.");
    group.models.push({ name, description, sources });
  }
  return groups;
}

export function filterEquipmentCatalog(groups: EquipmentGroup[], query: string): EquipmentGroup[] {
  const terms = searchKey(query.trim()).split(/\s+/).filter(Boolean);
  return groups.map(({ title, models }) => ({
    title,
    models: models.filter(({ name, description }) => {
      const searchable = searchKey([title, name, description].join(" "));
      return terms.every((term) => searchable.includes(term));
    }),
  })).filter(({ models }) => models.length > 0);
}
