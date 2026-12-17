import { Check, Minus } from "lucide-react";
import { CourseVisual } from "./course-visual";
import { SlideAccess } from "./lesson-library";
import type { Level, Progress, Task } from "./domain";

type StudyUnit = NonNullable<Level["studyUnits"]>[number];
type Reading = StudyUnit & { tasks: Task[] };

// Local curriculum edits can add or remove tasks. A packaged grouping must
// never hide a personal addition or toggle a task from another topic.
export function topicReadings(level: Level): Reading[] {
  if (!level.studyUnits?.length || level.resource) return [];
  const remaining = new Map(level.tasks.map((task) => [task.id, task]));
  const readings: Reading[] = [];
  for (const unit of level.studyUnits) {
    const tasks = unit.taskIds.flatMap((id) => {
      const task = remaining.get(id);
      remaining.delete(id);
      return task ? [task] : [];
    });
    if (tasks.length)
      readings.push({ ...unit, tasks, taskIds: tasks.map((t) => t.id) });
  }
  for (const task of remaining.values())
    readings.push({ title: task.title, taskIds: [task.id], tasks: [task] });
  return readings;
}

function sourceRange(unit: Reading) {
  const sources = unit.tasks.map((task) => task.source).filter((s) => !!s);
  const first = sources[0];
  if (!first) return "";
  if (first.focusPages) {
    const pages = first.focusPages;
    return [
      `PDF ${/^\d+$/.test(pages) ? "p." : "pp."} ${pages}`,
      first.sourceElement,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const numbers = sources.map(
    (s) => s.slideLabel ?? String(s.slideNumber ?? s.slideRange),
  );
  for (const extra of unit.additionalSources ?? [])
    numbers.push(String(extra.slideNumber));
  const sequential = numbers.every(
    (s, i) => Number(s) === Number(numbers[0]) + i,
  );
  const slides =
    numbers.length === 1
      ? `Slide ${numbers[0]}`
      : `Slides ${sequential ? numbers[0] + "–" + numbers.at(-1) : numbers.join(", ")}`;
  if (!first.mergedPdfPage) return slides;
  const pages = sources.map((s) => s.mergedPdfPage);
  const merged = first.sourceFilename !== "All Slides.pdf";
  const range =
    pages.length === 1
      ? `p. ${pages[0]}`
      : merged && pages.every((p, i) => p === pages[0]! + i)
        ? `pp. ${pages[0]}–${pages.at(-1)}`
        : `pp. ${pages.join(", ")}`;
  return `${slides} · ${merged ? "Merged " : ""}PDF ${range}`;
}

function OriginalSource({ task }: { task: Task }) {
  const { source, description, title } = task;
  const pdf = source?.focusPages;
  const caption = pdf
    ? `Outline range · PDF ${source.pdfPages}`
    : `Slide ${source?.slideLabel ?? source?.slideNumber ?? source?.slideRange} · ${
        source?.mergedPdfPage
          ? "PDF p. " + source.mergedPdfPage
          : "Outline p. " + source?.outlinePage
      }`;
  return (
    <section className="unit-source" data-source-task={task.id}>
      {source && <small>{caption}</small>}
      {!pdf && !/^(Visual \/ image-only|\d+$)/.test(title) && (
        <strong>{title}</strong>
      )}
      {description && (
        <p>{description.replace(/\[Visual material:[^\]]+\]/g, "").trim()}</p>
      )}
      {source?.notes?.map((note, i) => (
        <p key={i}>{note}</p>
      ))}
      {source?.originalText && (
        <details>
          <summary>Original slide text</summary>
          <p>{source.originalText}</p>
        </details>
      )}
      {!!source?.visualMaterial?.length && (
        <CourseVisual
          taskId={task.id}
          caption={caption + " · " + title}
          figures={source.embeddedFigures}
        />
      )}
      {source?.pageAssets?.map(({ id, page }) => (
        <CourseVisual
          key={id}
          taskId={id}
          caption={source.sourceFilename + " · p. " + page}
          page={page}
        />
      ))}
    </section>
  );
}

export function StudyChecklist({
  academic = false,
  level,
  readings,
  progress,
  onToggle,
}: {
  level: Level;
  academic?: boolean;
  readings: Reading[];
  progress: Progress;
  onToggle: (level: Level, id: string, ids: string[]) => void;
}) {
  return readings.map((unit) => {
    const done = unit.taskIds.filter((id) => progress.tasks[id]).length;
    const complete = done === unit.taskIds.length;
    const partial = done > 0 && !complete;
    const first = unit.tasks[0];
    const handout = !!first.source?.focusPages;
    return (
      <div
        className="task-entry study-unit"
        key={first.id}
        data-task-id={first.id}
      >
        <div className={`task-row ${complete ? "checked" : ""}`}>
          <label style={{ display: "contents" }}>
            <input
              type="checkbox"
              checked={complete}
              aria-label={unit.title}
              ref={(input) => {
                if (input) input.indeterminate = partial;
              }}
              onChange={() => onToggle(level, first.id, unit.taskIds)}
            />
            <span className="task-checkbox">
              {complete ? (
                <Check size={16} />
              ) : partial ? (
                <Minus size={16} />
              ) : null}
            </span>
          </label>
          <span className="task-copy">
            <strong>{unit.title}</strong>
            {!academic && (
              <>
                <small className="task-source">{sourceRange(unit)}</small>
                {handout && first.title !== unit.title && (
                  <small className="task-source-note">{first.title}</small>
                )}
              </>
            )}
            {!academic && partial && (
              <small>
                {done}/{unit.tasks.length} source entries already completed
              </small>
            )}
          </span>
        </div>
        {academic && (
          <SlideAccess
            ids={unit.taskIds}
            additionalSlides={unit.additionalSources?.map((s) => s.slideNumber)}
          />
        )}
        {!academic && (first.source || first.description) && (
          <details className="slide-notes">
            <summary>
              {handout ? "Original pages" : "Slide notes and sources"}
            </summary>
            {unit.tasks.map((task) => (
              <OriginalSource key={task.id} task={task} />
            ))}
            {unit.additionalSources?.map((source) => (
              <section key={source.slideNumber} className="unit-source">
                <small>
                  Slide {source.slideNumber} · Outline p. {source.outlinePage}
                </small>
                <strong>{source.title}</strong>
                <p>{source.description}</p>
              </section>
            ))}
          </details>
        )}
      </div>
    );
  });
}
