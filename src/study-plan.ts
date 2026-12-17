import { z } from "zod";
import { tracks } from "./standings";

// Read legacy saves without starting a plan or changing stored history.
const dayRecord = z.object({
  day: z.string(),
  ids: z.array(z.string()),
  prior: z.array(z.string()).optional(),
  target: z.number().int().nonnegative().nullable(),
  key: z.string(),
  met: z.boolean(),
});
export const planSchema = z.object({
  track: z.enum(tracks).nullable().optional(),
  off: z.boolean().optional(),
  pause: z.string().optional(),
  seen: z.string().optional(),
  focus: z.string().optional(),
  focusDay: z.string().optional(),
  dates: z.record(z.string(), z.string().nullable()).optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  history: z.record(z.string(), z.number()).optional(),
  daily: z.record(z.string(), dayRecord).optional(),
});
export type Plan = z.infer<typeof planSchema>;
