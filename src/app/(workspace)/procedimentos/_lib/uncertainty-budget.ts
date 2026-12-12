import { z } from "zod";

export const UNCERTAINTY_BASES = {
  standard: "Incerteza padrão (u)",
  rectangular: "Retangular simétrica (semilargura)",
  triangular: "Triangular simétrica (semilargura)",
  expanded: "Incerteza expandida de origem (U)",
} as const;

const basis = z.enum(["standard", "rectangular", "triangular", "expanded"]);
const textNumber = z.preprocess((value) =>
  typeof value === "string" && value.trim() !== "" ? Number(value.replace(",", ".")) : value,
  z.number().finite(),
);
const component = z.object({
  description: z.string().trim().min(1, "Informe a descrição de cada componente.").max(120),
  unit: z.string().trim().min(1, "Informe a unidade de cada componente.").max(32),
  basis,
  magnitude: z.number().nonnegative(),
  sensitivity: z.number(),
  source_coverage_factor: z.number().min(1).nullable(),
});
const budgetFields = z.object({
  coverage_factor: z.number().min(1),
  components: z.array(component).max(100),
});

export type BudgetInput = z.infer<typeof budgetFields>;

export const uncertaintyBudgetSchema = budgetFields.extend({
  version: z.literal(1),
  combined_uncertainty: z.number().nonnegative(),
  expanded_uncertainty: z.number().nonnegative(),
});
export type UncertaintyBudget = z.infer<typeof uncertaintyBudgetSchema>;

const componentForm = component.extend({
  magnitude: textNumber.refine((value) => value >= 0, "Informe uma magnitude maior ou igual a zero."),
  sensitivity: textNumber,
  source_coverage_factor: z.preprocess((value) => value === "" ? null : value, textNumber.nullable()),
}).superRefine((value, context) => {
  if (value.basis === "expanded" && (value.source_coverage_factor === null || value.source_coverage_factor < 1)) {
    context.addIssue({ code: "custom", path: ["source_coverage_factor"], message: "Informe o fator de abrangência de origem." });
  }
}).transform((value) => ({
  ...value,
  source_coverage_factor: value.basis === "expanded" ? value.source_coverage_factor : null,
}));

export const budgetEditorSchema = z.object({
  coverage_factor: textNumber.refine((value) => value >= 1, "Informe um fator de abrangência maior ou igual a 1."),
  components: z.array(componentForm).max(100),
}).transform((value) => value.components.length > 0 ? value : null)
  .refine((value) => value === null || Number.isFinite(calculateUncertainty(value).expanded), "A incerteza calculada excede o limite numérico.");

export const budgetFormSchema = z.string().transform((raw, context) => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch {
    context.addIssue({ code: "custom", message: "Orçamento de incerteza inválido." });
    return z.NEVER;
  }
}).pipe(budgetEditorSchema);

export function calculateUncertainty(input: BudgetInput): { combined: number; expanded: number } {
  const contributions = input.components.map((item) => {
    const divisor = item.basis === "rectangular" ? Math.sqrt(3)
      : item.basis === "triangular" ? Math.sqrt(6)
        : item.basis === "expanded" ? item.source_coverage_factor ?? NaN
          : 1;
    return item.magnitude / divisor * item.sensitivity;
  });
  const combined = Math.hypot(...contributions);
  return { combined, expanded: combined * input.coverage_factor };
}

const significantDigits = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 8 });

export function formatUncertainty(value: number): string {
  return significantDigits.format(value);
}
