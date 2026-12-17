import type { Curriculum, World } from "./domain";
import { synchronizeRegions } from "./curriculum-regions";

import { localRules } from "./local-rules";
import { optionalCoursePackage } from "./course-content";

const rules = (optionalCoursePackage("academicRules") as typeof localRules | undefined) ?? localRules;
export const excludedTaskIds = new Set(rules.excludedTaskIds);
export const excludedLevelIds = new Set(rules.excludedLevelIds);
export const archivedSectionIds = new Set(rules.archivedSectionIds);
const { academicTitles } = rules;

export function isRetiredDestination(id: string) {
  return (
    excludedLevelIds.has(id) ||
    [...archivedSectionIds].some(
      (section) => id === `${section}-research-outpost`,
    )
  );
}

function studyTitle({ id, title }: { id: string; title: string }) {
  const rename = academicTitles[id];
  return rename?.[0] === title ? rename[1] : title;
}

// The public leaderboard still uses the original registries for these two courses.
// Keep historical scores comparable while course mastery uses just the study checklist.
export function retiredCompetitiveTasks(worldId: string) {
  return [...excludedTaskIds].filter((id) => id.startsWith(`${worldId}-`));
}

export function applyAcademicCleanup(curriculum: Curriculum) {
  const cleanWorld = (world: World): World => {
    const retired = new Map(
      world.levels
        .filter((l) => excludedLevelIds.has(l.id))
        .map((l) => [l.id, l]),
    );
    function activePrerequisites(
      ids: string[],
      seen = new Set<string>(),
    ): string[] {
      return ids.flatMap((id) => {
        if (!excludedLevelIds.has(id)) return [id];
        if (seen.has(id)) return [];
        return activePrerequisites(
          retired.get(id)?.prerequisiteLevelIds ?? [],
          new Set([...seen, id]),
        );
      });
    }
    let derivedCountsChanged = retired.size > 0;
    const active = world.levels.filter((level) => !retired.has(level.id));
    if (retired.size) active.sort((a, b) => a.order - b.order);
    const levels = active.map((level, index) => {
        const tasks = level.tasks
          .filter((task) => !excludedTaskIds.has(task.id))
          .map((task) => {
            const title = studyTitle(task);
            const prerequisiteTaskIds = task.prerequisiteTaskIds.filter(
              (id) => !excludedTaskIds.has(id),
            );
            return title !== task.title ||
              prerequisiteTaskIds.length !== task.prerequisiteTaskIds.length
              ? { ...task, title, prerequisiteTaskIds }
              : task;
          });
        if (tasks.length !== level.tasks.length) derivedCountsChanged = true;
        return {
          ...level,
          title: studyTitle(level),
          order: retired.size ? index + 1 : level.order,
          prerequisiteLevelIds: [
            ...new Set(activePrerequisites(level.prerequisiteLevelIds)),
          ],
          tasks,
        };
      });
    const lectureBlocks = world.lectureBlocks?.filter(
      (b) => !archivedSectionIds.has(b.id),
    );
    derivedCountsChanged ||=
      lectureBlocks?.length !== world.lectureBlocks?.length;
    const result = {
      ...world,
      levels,
      ...(lectureBlocks ? { lectureBlocks } : {}),
    };
    return derivedCountsChanged ? synchronizeRegions(result) : result;
  };
  curriculum.worlds = curriculum.worlds.map(cleanWorld);
  curriculum.initialProgress.completedTaskIds =
    curriculum.initialProgress.completedTaskIds.filter(
      (id) => !excludedTaskIds.has(id),
    );
  return curriculum;
}
