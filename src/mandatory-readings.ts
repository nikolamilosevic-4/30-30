import type { Level, Progress } from "./domain";
import { optionalCoursePackage } from "./course-content";
import { localRules } from "./local-rules";

export type ReadingHouse = {
  id: string;
  worldId: string;
  lesson: string;
  before: string;
  title: string;
  book: string;
  page?: number;
  checks: { id: string; label: string; included?: string }[];
  exclusions?: string[];
};

export const comparative = "comparative-neuroanatomy";
export const foundations = "cognitive-neuroscience";
const rules = (optionalCoursePackage("academicRules") ?? localRules) as {
  mandatoryReadings?: ReadingHouse[];
};
const houses = rules.mandatoryReadings ?? [];
const byId = new Map(houses.map((h) => [h.id, h]));
const before = new Map(houses.map((h) => [h.before, h]));
export const readingHouse = (id: string) => byId.get(id);

export function readingComplete(h: ReadingHouse, progress: Progress) {
  return h.checks.every((check) => progress.readingScopes?.[check.id] === true);
}

export function readingProgress(
  worldId: string,
  progress: Progress,
  levels?: readonly Level[],
) {
  // Electives only apply at course level. A required house belongs to the
  // same lesson, territory and faculty as its following academic topic.
  if (worldId !== foundations && (worldId !== comparative || levels))
    return { done: 0, total: 0 };
  const relevant = houses.filter(
    (h) =>
      h.worldId === worldId &&
      (!levels || levels.some((l) => l.id === h.before)),
  );
  const total = worldId === comparative ? 2 : relevant.length;
  const count = relevant.filter((h) => readingComplete(h, progress)).length;
  return { done: Math.min(total, count), total };
}

export function withReadingCredit(
  core: { done: number; total: number; percent: number | null },
  credit: { done: number; total: number },
) {
  if (!credit.total) return core;
  const done = core.done + credit.done,
    total = core.total + credit.total;
  return { done, total, percent: (100 * done) / total };
}

// Navigation-only levels never enter the curriculum, task registry or topic count.
export function readingBefore(level: Level): Level | undefined {
  const h = before.get(level.id);
  if (!h) return;
  return {
    id: h.id,
    title: h.title,
    type: "assignment",
    order: level.order,
    lectureBlockId: h.lesson,
    tasks: [],
    prerequisiteLevelIds: [],
  };
}
export function routeLevels(levels: Level[]): Level[] {
  return levels.flatMap((level) => {
    const stop = readingBefore(level);
    return stop ? [stop, level] : [level];
  });
}
