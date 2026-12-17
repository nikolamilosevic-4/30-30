import { requiredTaskProgress, type Curriculum } from "./domain";
import type { Profile } from "./profiles";
import { retiredCompetitiveTasks } from "./curriculum-cleanup";

export const ACADEMIC_INTRO =
  "Built from our supplied course materials and lecture-slide outlines, with a shared goal of 30/30 in every course. Research is supplementary.";

export const SHARED_COURSES = [
  "neural-foundations",
  "cognitive-neuroscience",
] as const;

/** Public comparison data deliberately contains no tasks, notes, PDFs or exam results. */
export interface PlayerSummary {
  id: string;
  name: string;
  avatarId: string;
  updatedAt: string;
  courses: {
    id: string;
    title: string;
    participating: boolean;
    percent: number | null;
  }[];
  competitivePercent: number | null;
}
export function playerSummary(
  profile: Profile,
  curriculum: Curriculum,
): PlayerSummary {
  const courses = SHARED_COURSES.map((id) => {
    const world = curriculum.worlds.find((w) => w.id === id);
    const participating = profile.subjectIds.includes(id);
    // This legacy summary uses the original task registry, separate from sharedScore.
    const core = world && requiredTaskProgress(world.levels, profile.progress);
    const retired = retiredCompetitiveTasks(id);
    const percent = core && core.total
      ? ((core.done + retired.filter((taskId) => profile.progress.tasks[taskId] === true).length) / (core.total + retired.length)) * 100
      : null;
    return {
      id,
      title: world?.title ?? id,
      participating,
      percent: participating ? percent : null,
    };
  });
  return {
    id: profile.id,
    name: `${profile.firstName} ${profile.lastName}`.trim(),
    avatarId: profile.avatarId,
    updatedAt: profile.savedAt,
    courses,
    competitivePercent: courses.every((c) => c.percent !== null)
      ? courses.reduce((sum, c) => sum + c.percent!, 0) / 2
      : null,
  };
}
