import { metrics, type Curriculum } from "./domain";
import type { Profile } from "./profiles";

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
    return {
      id,
      title: world?.title ?? id,
      participating,
      percent:
        participating && world
          ? metrics(world, profile.progress).percent
          : null,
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
