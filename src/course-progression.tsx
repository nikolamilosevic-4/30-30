import type { Level, Progress, World } from "./domain";
import { researchMetrics, type ResearchState } from "./research";
import { ProgressBar } from "./components";

export function courseCounters(
  world: World,
  progress: Progress,
  research: ResearchState,
) {
  const mastered = (topic: Level) =>
    topic.tasks.length > 0 && topic.tasks.every((t) => progress.tasks[t.id]);
  const lessons = world.lectureBlocks ?? [];
  const lessonTopics = lessons.map((l) =>
    l.levelIds
      .map((id) => world.levels.find((t) => t.id === id))
      .filter((t): t is Level => !!t),
  );
  const papers = researchMetrics(research, world.id);
  return [
    {
      label: "Lessons completed",
      done: lessonTopics.filter(
        (topics) => topics.length > 0 && topics.every(mastered),
      ).length,
      total: lessons.length,
    },
    {
      label: "Topics mastered",
      done: world.levels.filter(mastered).length,
      total: world.levels.length,
    },
    { label: "Research papers read", done: papers.paper, total: papers.total },
  ];
}
export function CourseProgression({
  world,
  progress,
  research,
}: {
  world: World;
  progress: Progress;
  research: ResearchState;
}) {
  return (
    <>
      {courseCounters(world, progress, research).map((stat) => {
        const percent = stat.total ? (stat.done / stat.total) * 100 : 0;
        return (
          <div className="course-progress-stat" key={stat.label}>
            <span className="course-progress-label">{stat.label}</span>
            <div className="course-progress-values">
              <strong>
                {stat.done}
                <span> / {stat.total}</span>
              </strong>
              <span>{percent.toFixed(1)}%</span>
            </div>
            <ProgressBar value={percent} label={stat.label} />
          </div>
        );
      })}
    </>
  );
}
