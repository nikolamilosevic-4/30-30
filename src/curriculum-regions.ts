import type { World } from "./domain";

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
