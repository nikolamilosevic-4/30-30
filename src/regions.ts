import {
  isComplete,
  countsTowardCourseProgress,
  requiredTaskProgress,
  type Level,
  type Progress,
  type World,
} from "./domain";

import { readingHouse, readingProgress, withReadingCredit } from "./mandatory-readings";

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
  id = readingHouse(id)?.before ?? id;
  return Math.max(
    0,
    studyRegions(world).findIndex((r) => r.levels.some((l) => l.id === id)),
  );
}

export function regionProgress(
  region: StudyRegion,
  world: World,
  progress: Progress,
) {
  const tasks = withReadingCredit(requiredTaskProgress(region.levels, progress), readingProgress(world.id, progress, region.levels));
  const coursework = region.levels.filter(countsTowardCourseProgress);
  const levelsDone = coursework.filter((l) =>
    isComplete(l, progress),
  ).length;
  return {
    ...tasks,
    percent: world.progressionUnit === "topics"
      ? 100 * levelsDone / Math.max(1, coursework.length)
      : (tasks.percent ?? 0),
    levelsDone,
    unlocked: true,
  };
}

export { synchronizeRegions } from "./curriculum-regions";
