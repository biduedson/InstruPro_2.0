type Source = { label: string; url: string };
type Equipment = {
  name: string;
  description: string;
  sources: Source[];
  diagnostic?: { href: string; simulated: boolean; serialPilot?: boolean };
};
export type EquipmentGroup = { title: string; models: Equipment[] };

function searchKey(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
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
