import { z } from "zod";

export const inventoryOutcomesSchema = z.array(z.strictObject({
  line: z.number().int().min(2),
  tag: z.string(),
  status: z.enum(["imported", "duplicate", "excluded", "invalid"]),
  instrument_id: z.uuid().nullable(),
}));

export type InventoryOutcome = z.infer<typeof inventoryOutcomesSchema>[number];
