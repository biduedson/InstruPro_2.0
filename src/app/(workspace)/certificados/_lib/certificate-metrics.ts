const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });

export function certificateNumber(value: number): string {
  return number.format(value);
}
