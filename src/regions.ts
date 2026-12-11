import {
  isComplete,
  type Level,
  type Progress,
  type World,
} from "./domain";

export interface StudyRegion {
  id: string;
  title: string;
  levels: Level[];
}
export interface StudyTerritory extends StudyRegion {
  regions: StudyRegion[];
}
export interface StudyFaculty extends StudyTerritory {
  territories: StudyTerritory[];
}
export function studyFaculties(world: World): StudyFaculty[] {
  const territories = studyTerritories(world);
  return (world.facultyBlocks ?? []).map((f) => {
    const members = territories.filter((t) =>
      f.courseSectionIds.includes(t.id),
    );
    return {
      id: f.id,
      title: f.title,
      territories: members,
      regions: members.flatMap((t) => t.regions),
      levels: members.flatMap((t) => t.levels),
    };
  });
}
export function facultyForRegion(world: World, regionId: string) {
  return (
    world.facultyBlocks?.findIndex((f) =>
      f.lectureBlockIds.includes(regionId),
    ) ?? -1
  );
}
export function studyTerritories(world: World): StudyTerritory[] {
  const regions = studyRegions(world);
  return (world.courseSections ?? []).map((s) => {
    const members = s.lectureBlockIds
      .map((id) => regions.find((r) => r.id === id)!)
      .filter(Boolean);
    return {
      id: s.id,
      title: s.title,
      regions: members,
      levels: members.flatMap((r) => r.levels),
    };
  });
}
export function territoryForRegion(world: World, regionId: string) {
  return (
    world.courseSections?.findIndex((s) =>
      s.lectureBlockIds.includes(regionId),
    ) ?? -1
  );
}

export function studyRegions(world: World): StudyRegion[] {
  if (world.lectureBlocks?.length)
    return world.lectureBlocks.map((block) => ({
      id: block.id,
      title: block.title,
      levels: block.levelIds
        .map((id) => world.levels.find((l) => l.id === id)!)
        .filter(Boolean),
    }));
  // Until actual lecture blocks are supplied, keep one ungrouped course route.
  // Never invent lecture regions or partition the curriculum into fixed-size pages.
  return world.levels.length
    ? [
        {
          id: `${world.id}-course-route`,
          title: "Course route",
          levels: world.levels,
        },
      ]
    : [];
}

export function regionForLevel(world: World, id: string) {
  return Math.max(
    0,
    studyRegions(world).findIndex((r) => r.levels.some((l) => l.id === id)),
  );
}

export function regionProgress(
  region: StudyRegion,
  _world: World,
  progress: Progress,
) {
  const tasks = region.levels.flatMap((l) => l.tasks.filter((t) => t.required));
  const done = tasks.filter((t) => progress.tasks[t.id]).length;
  const levelsDone = region.levels.filter((l) =>
    isComplete(l, progress),
  ).length;
  return {
    done,
    total: tasks.length,
    percent: tasks.length ? (done / tasks.length) * 100 : 0,
    levelsDone,
    unlocked: true,
  };
}

// Recompute grouping metadata after an explicit editor change or a source merge.
// Unassigned legacy/custom levels are retained in the last region, with their IDs intact.
export function synchronizeRegions(world: World): World {
  if (!world.lectureBlocks?.length) return world;
  const blockIds = new Set(world.lectureBlocks.map((b) => b.id));
  const levels = world.levels.map((l) => ({
    ...l,
    lectureBlockId:
      l.lectureBlockId && blockIds.has(l.lectureBlockId)
        ? l.lectureBlockId
        : world.lectureBlocks!.at(-1)!.id,
  }));
  const lectureBlocks = world.lectureBlocks.map((b) => {
    const members = levels.filter((l) => l.lectureBlockId === b.id);
    const section =
      world.courseSections?.find((s) => s.id === b.courseSectionId) ??
      world.courseSections?.find((s) => s.lectureBlockIds.includes(b.id)) ??
      world.courseSections?.at(-1);
    return {
      ...b,
      ...(section ? { courseSectionId: section.id } : {}),
      levelIds: members.map((l) => l.id),
      levelCount: members.length,
      taskCount: members.reduce((count, l) => count + l.tasks.length, 0),
    };
  });
  const result = {
    ...world,
    levels,
    lectureBlocks,
    ...(world.courseSections
      ? {
          courseSections: world.courseSections.map((s) => {
            const blocks = lectureBlocks.filter(
              (b) => b.courseSectionId === s.id,
            );
            return {
              ...s,
              lectureBlockIds: blocks.map((b) => b.id),
              lectureCount: blocks.length,
              levelCount: blocks.reduce((n, b) => n + b.levelCount, 0),
              taskCount: blocks.reduce((n, b) => n + b.taskCount, 0),
              slideCount: blocks.reduce((n, b) => n + (b.slideCount ?? 0), 0),
            };
          }),
        }
      : {}),
  };
  if (result.facultyBlocks)
    result.facultyBlocks = result.facultyBlocks.map((f) => {
      const sections =
        result.courseSections?.filter((s) => s.facultyBlockId === f.id) ?? [];
      return {
        ...f,
        courseSectionIds: sections.map((s) => s.id),
        lectureBlockIds: sections.flatMap((s) => s.lectureBlockIds),
        lectureCount: sections.reduce((n, s) => n + s.lectureCount, 0),
        levelCount: sections.reduce((n, s) => n + s.levelCount, 0),
        taskCount: sections.reduce((n, s) => n + s.taskCount, 0),
        slideCount: sections.reduce((n, s) => n + s.slideCount, 0),
      };
    });
  return result;
}
