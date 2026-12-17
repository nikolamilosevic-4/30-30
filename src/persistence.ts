import { planSchema } from "./study-plan";
import { z } from "zod";
import { gzipSync, gunzipSync, strToU8, strFromU8 } from "fflate";
import {
  initialResearch,
  reconcileResearch,
  researchStateSchema,
} from "./research";
import {
  seed,
  parseCurriculum,
  worldSchema,
  examSchema,
  assignmentRouteStop,
  type Curriculum,
  type SaveData,
  type World,
} from "./domain";
export const STORAGE_KEY = "mindquest.save.v1";
export const progressSchema = z.object({
  study: planSchema.optional(),
  quizzes: z.record(z.string(), z.object({
    attempts: z.number().int().positive(), latest: z.number().int().nonnegative(),
    best: z.number().int().nonnegative(), total: z.number().int().positive(), at: z.string(),
  }).refine(r => r.latest <= r.best && r.best <= r.total)).optional(),
  readingScopes: z.record(z.string(), z.boolean()).optional(),
  tasks: z.record(z.string(), z.boolean()),
  registered: z.record(z.string(), z.boolean()),
  exams: z.record(z.string(), z.enum(["pending", "taken", "passed"])),
  dateOverrides: z.record(z.string(), examSchema),
});
export const settingsSchema = z.object({
  dockCollapsed:z.boolean().optional(),
  topicPanel: z
    .object({
      left: z.number().finite().nonnegative(),
      top: z.number().finite().nonnegative(),
      width: z.number().finite().positive(),
      height: z.number().finite().positive(),
    })
    .optional(),
  quality: z.enum(["low", "high"]).default("high"),
  reducedMotion: z.boolean(),
  listMode: z.boolean(),
});
export const defaultSettings = () => ({
  quality: "high" as const,
  reducedMotion:
    typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  listMode: false,
});
const saveSchema = z.object({
  research: researchStateSchema.optional(),
  researchFiles: z
    .record(
      z.string(),
      z.object({
        name: z.string(),
        data: z
          .string()
          .startsWith("JVBERi0")
          .regex(/^[A-Za-z0-9+/]*={0,2}$/),
      }),
    )
    .optional(),
  version: z.literal(1),
  curriculum: z.unknown(),
  source: z.unknown(),
  progress: progressSchema,
  settings: settingsSchema,
  savedAt: z.string(),
});
export function initialSave(curriculum = seed): SaveData {
  return {
    research: initialResearch(),
    version: 1,
    curriculum: structuredClone(curriculum),
    source: structuredClone(curriculum),
    progress: {
      tasks: Object.fromEntries(
        curriculum.worlds.flatMap((w) =>
          w.levels.flatMap((l) =>
            l.tasks.map((t) => [
              t.id,
              curriculum.initialProgress.completedTaskIds.includes(t.id) ||
                t.completed === true,
            ]),
          ),
        ),
      ),
      registered: Object.fromEntries(
        curriculum.worlds.map((w) => [
          w.id,
          curriculum.initialProgress.registrationStatusByWorld[w.id] ===
            "registered",
        ]),
      ),
      exams: { ...curriculum.initialProgress.examStatusByWorld },
      dateOverrides: {},
    },
    settings: defaultSettings(),
    savedAt: new Date().toISOString(),
  };
}
export function parseBackup(value: unknown): SaveData {
  // Lossless local-storage envelope. Full exported backups remain plain JSON.
  // Older saves are still accepted unchanged, including their original IDs.
  const envelope = z
    .object({ encoding: z.literal("gzip-base64"), payload: z.string() })
    .safeParse(value);
  if (envelope.success) {
    const bytes = Uint8Array.from(atob(envelope.data.payload), (c) =>
      c.charCodeAt(0),
    );
    value = JSON.parse(strFromU8(gunzipSync(bytes)));
  }
  const v = saveSchema.parse(value);
  return {
    ...v,
    research: reconcileResearch(v.research ?? initialResearch()),
    curriculum: parseCurriculum(v.curriculum),
    source: parseCurriculum(v.source),
  };
}
// Three-way source reconciliation: unchanged local values follow source edits;
// local edits win conflicts. ID arrays merge additively: source deletions never erase work.
function reconcile(old: unknown, local: unknown, incoming: unknown): unknown {
  if (
    Array.isArray(local) &&
    Array.isArray(incoming) &&
    [...local, ...incoming].every(
      (x) => x && typeof x === "object" && "id" in x,
    )
  ) {
    const before = Array.isArray(old) ? old : [];
    return [
      ...local.map((l) => {
        const n = incoming.find((n) => n.id === l.id);
        return n
          ? reconcile(
              before.find((o) => o.id === l.id),
              l,
              n,
            )
          : l;
      }),
      ...incoming.filter((n) => !local.some((l) => l.id === n.id)),
    ];
  }
  if (
    local &&
    incoming &&
    typeof local === "object" &&
    typeof incoming === "object" &&
    !Array.isArray(local) &&
    !Array.isArray(incoming)
  ) {
    const a = local as Record<string, unknown>,
      b = incoming as Record<string, unknown>,
      o = (old ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [
        k,
        k in b ? (k in a ? reconcile(o[k], a[k], b[k]) : b[k]) : a[k],
      ]),
    );
  }
  if (JSON.stringify(old) === JSON.stringify(local))
    return structuredClone(incoming);
  return local;
}
export function reconcileSource(saved: SaveData, source: Curriculum): SaveData {
  if (JSON.stringify(saved.source) === JSON.stringify(source)) return saved;
  const raw = structuredClone(
    reconcile(saved.source, saved.curriculum, source),
  ) as Curriculum;
  // Pending/ready and order are derived from the merged local tree.
  raw.worlds.forEach((w) => {
    // Keep newly imported activities beside their lesson in an existing local course.
    for (const activity of w.levels.filter(assignmentRouteStop)) {
      const after = assignmentRouteStop(activity)!.afterLevelId;
      if (!w.levels.some((level) => level.id === after)) continue;
      w.levels.splice(w.levels.indexOf(activity), 1);
      w.levels.splice(w.levels.findIndex((level) => level.id === after) + 1, 0, activity);
    }
    w.levels.forEach((l, i) => {
      l.order = i + 1;
    });
    w.syllabusStatus = w.levels.length ? "ready" : "pending";
  });
  raw.worlds = raw.worlds.map(synchronizeRegions);
  raw.initialProgress.completedTaskIds =
    saved.curriculum.initialProgress.completedTaskIds.filter((id) =>
      raw.worlds.some((w) =>
        w.levels.some((l) => l.tasks.some((t) => t.id === id)),
      ),
    );
  const curriculum = parseCurriculum(raw),
    tasks = { ...saved.progress.tasks };
  curriculum.worlds.forEach((w) =>
    w.levels.forEach((l) =>
      l.tasks.forEach((t) => {
        if (!Object.hasOwn(tasks, t.id))
          tasks[t.id] =
            t.completed === true ||
            source.initialProgress.completedTaskIds.includes(t.id);
      }),
    ),
  );
  return {
    ...saved,
    curriculum,
    source: structuredClone(source),
    progress: { ...saved.progress, tasks },
  };
}
export function loadSave(storage: Pick<Storage, "getItem">, source = seed) {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null
    ? initialSave(source)
    : reconcileSource(parseBackup(JSON.parse(raw)), source);
}
export function prepareRestore(value: unknown): SaveData {
  return reconcileSource(parseBackup(value), seed);
}
export function persist(storage: Pick<Storage, "setItem">, save: SaveData) {
  const bytes = gzipSync(
    strToU8(
      JSON.stringify({
        ...save,
        researchFiles: undefined,
        savedAt: new Date().toISOString(),
      }),
    ),
    { level: 6 },
  );
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      encoding: "gzip-base64",
      payload: btoa(binary),
    }),
  );
}
export interface MergePreview {
  next: SaveData;
  removed: string[];
  added: string[];
  renamed: string[];
  world: World;
}
export function previewImport(
  save: SaveData,
  input: unknown,
  selectedId?: string,
): MergePreview {
  const wrapper = z
    .object({
      world: z.unknown(),
      completedTaskIds: z.array(z.string()).optional(),
    })
    .safeParse(input);
  const world = worldSchema.parse(wrapper.success ? wrapper.data.world : input);
  if (selectedId && world.id !== selectedId)
    throw Error(
      `This editor is for ${selectedId}; imported world ID is ${world.id}. Choose the matching world.`,
    );
  const previous = save.curriculum.worlds.find((w) => w.id === world.id);
  if (!previous)
    throw Error(
      `Unknown world ${world.id}. Use one of the five existing world IDs.`,
    );
  const oldItems = previous.levels.flatMap((l) => [l, ...l.tasks]),
    newItems = world.levels.flatMap((l) => [l, ...l.tasks]);
  const raw = structuredClone(save.curriculum);
  raw.worlds = raw.worlds.map((w) => (w.id === world.id ? world : w));
  raw.initialProgress.completedTaskIds =
    raw.initialProgress.completedTaskIds.filter((id) =>
      raw.worlds.some((w) =>
        w.levels.some((l) => l.tasks.some((t) => t.id === id)),
      ),
    );
  const curriculum = parseCurriculum(raw),
    tasks = { ...save.progress.tasks };
  const supplied = wrapper.success ? (wrapper.data.completedTaskIds ?? []) : [];
  supplied.forEach((id) => {
    if (!world.levels.some((l) => l.tasks.some((t) => t.id === id)))
      throw Error(`completedTaskIds contains unknown task ${id}.`);
  });
  world.levels.forEach((l) =>
    l.tasks.forEach((t) => {
      if (!Object.hasOwn(tasks, t.id))
        tasks[t.id] = t.completed === true || supplied.includes(t.id);
    }),
  );
  return {
    next: { ...save, curriculum, progress: { ...save.progress, tasks } },
    world,
    removed: oldItems
      .filter((i) => !newItems.some((n) => n.id === i.id))
      .map((i) => `${i.title} (${i.id})`),
    added: newItems
      .filter((i) => !oldItems.some((o) => o.id === i.id))
      .map((i) => i.title),
    renamed: newItems
      .filter((i) => oldItems.some((o) => o.id === i.id && o.title !== i.title))
      .map((i) => i.title),
  };
}
export function exportFile(value: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
import { synchronizeRegions } from "./regions";
