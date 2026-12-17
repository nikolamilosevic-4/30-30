import {
  isProgrammingWorld,
  isComplete,
  countsTowardCourseProgress,
  requiredTaskProgress,
  type Level,
  type Progress,
  type World,
} from "./domain";
import { researchMetrics, type ResearchState } from "./research";
import { studyRegions } from "./regions";
import { readingProgress } from "./mandatory-readings";
import { ProgressBar } from "./components";

export function courseCounters(
  world: World,
  progress: Progress,
  research: ResearchState,
) {
  if (isProgrammingWorld(world)) {
    const { done, total } = requiredTaskProgress(world.levels, progress);
    return [{ label: "Assignments & Tasks", done, total }];
  }
  const mastered = (topic: Level) =>
    topic.tasks.length > 0 &&
    topic.tasks.every((t) => progress.tasks[t.id] === true);
  const lessons = world.lectureBlocks ?? [];
  const topicsById = new Map(world.levels.map((topic) => [topic.id, topic]));
  const coursework = world.levels.filter(countsTowardCourseProgress);
  const papers = researchMetrics(research, world.id);
  return [
    {
      label: "Lessons completed",
      done: lessons.filter((lesson) => {
        const academicIds = lesson.levelIds.filter(
          (id) => !topicsById.get(id)?.resource,
        );
        return (
          academicIds.length > 0 &&
          academicIds.every((id) => {
            const topic = topicsById.get(id);
            return !!topic && mastered(topic);
          })
        );
      }).length,
      total: lessons.length,
    },
    {
      label: "Topics mastered",
      done: coursework.filter(mastered).length,
      total: coursework.length,
    },
    {
      label: "Research papers read",
      done: papers.papersRead,
      total: papers.paperTotal,
    },
  ];
}
export function courseProgressStats(world: World, progress: Progress) {
  const exercises = isProgrammingWorld(world);
  const lessons = exercises
    ? []
    : studyRegions(world)
        .map((l) => ({
          ...l,
          levels: l.levels.filter(
            (level) => !level.resource && level.tasks.length,
          ),
        }))
        .filter((l) => l.levels.length);
  const mastered = (level: Level) =>
    level.tasks.every((t) => progress.tasks[t.id] === true);
  const topics = lessons.flatMap((l) => l.levels);
  const credit = readingProgress(world.id, progress);
  // Programming groups required tasks by exercise instead of lecture.
  return [
    {
      label: "Lessons completed",
      total: exercises ? world.levels.length : lessons.length,
      done: exercises
        ? world.levels.filter((level) => isComplete(level, progress)).length
        : lessons.filter((lesson) => {
            const reading = readingProgress(world.id, progress, lesson.levels);
            return lesson.levels.every(mastered) && reading.done === reading.total;
          }).length,
    },
    {
      label: "Topics mastered",
      ...(exercises
        ? requiredTaskProgress(world.levels, progress)
        : { total: topics.length, done: topics.filter(mastered).length }),
    },
    ...(credit.total ? [{label: "Required readings completed", ...credit}] : []),
  ];
}

export function CourseProgression({
  world,
  progress,
}: {
  world: World;
  progress: Progress;
}) {
  const stats = courseProgressStats(world, progress);
  return (
    <>
      {stats.map((stat) => {
        const percent = stat.total ? (stat.done / stat.total) * 100 : 0;
        return (
          <div className="course-progress-stat" key={stat.label}>
            <span className="course-progress-label">{stat.label}</span>
            <div className="course-progress-values">
              <strong>
                {stat.done}
                <span> / {stat.total}</span>
              </strong>
              <span>{stat.label === "Required readings completed" ? Number(percent.toFixed(1)) : percent.toFixed(1)}%</span>
            </div>
            <ProgressBar value={percent} label={stat.label} />
          </div>
        );
      })}
    </>
  );
}
