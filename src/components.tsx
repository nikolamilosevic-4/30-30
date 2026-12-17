import { examContact } from "./local-rules";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCheck,
  FileJson,
  Flag,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  academicTopicNumber,
  countsTowardCourseProgress,
  countdown,
  effectiveExam,
  examSchema,
  formatDate,
  isComplete,
  isProgrammingWorld,
  metrics,
  readableError,
  registrationState,
  requiredTaskProgress,
  worldSchema,
  type Exam,
  type ExamStatus,
  type Level,
  type SaveData,
  type World,
} from "./domain";
import { exportFile, previewImport, type MergePreview } from "./persistence";
import { useGameTour } from "./tour";
import { adjacentTopic } from "./walking";
import { CourseVisual } from "./course-visual";
import { StudyChecklist, topicReadings } from "./study-units";
import { hasLesson, LessonProvider } from "./lesson-library";
import {
  usePanelWindow,
  type PanelEdge,
  type PanelWindowPreference,
} from "./panel-window";

export function Modal({
  title,
  eyebrow,
  children,
  onClose,
  wide = false,
  side = false,
  windowPreference,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  side?: boolean;
  windowPreference?: PanelWindowPreference;
}) {
  const floating = usePanelWindow(windowPreference);
  const touring = useGameTour()?.step != null;
  const ref = useRef<HTMLDivElement>(null),
    prior = useRef(document.activeElement as HTMLElement | null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const root = ref.current!;
    root.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      }
      if (e.key === "Tab") {
        const nodes = [
          ...root.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
          ),
        ].filter((n) => n.getClientRects().length);
        const first = nodes[0],
          last = nodes.at(-1);
        if (
          e.shiftKey &&
          (document.activeElement === first || document.activeElement === root)
        ) {
          e.preventDefault();
          last?.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last || document.activeElement === root)
        ) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    root.addEventListener("keydown", handler);
    const previous = prior.current;
    return () => {
      root.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className={`modal-backdrop ${side ? "side-backdrop" : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal={!touring}
        aria-label={title}
        tabIndex={-1}
        className={`panel ${wide ? "panel-wide" : ""} ${side ? "side-panel" : ""} ${windowPreference ? "topic-window" : ""}`}
        style={floating.style}
        data-no-world-keys
        onPointerDown={
          windowPreference ? (e) => e.stopPropagation() : undefined
        }
        onWheel={windowPreference ? (e) => e.stopPropagation() : undefined}
      >
        <header
          className="panel-heading"
          tabIndex={windowPreference && !floating.mobile ? 0 : undefined}
          aria-label={windowPreference ? "Move topic panel" : undefined}
          title={
            windowPreference && !floating.mobile
              ? "Drag to move · Double-click to reset · Arrow keys to move"
              : undefined
          }
          onPointerDown={(e) => floating.start(e, "move")}
          onPointerMove={floating.move}
          onPointerUp={floating.end}
          onPointerCancel={floating.cancel}
          onDoubleClick={(e) => {
            if (!(e.target as Element).closest("button")) floating.reset();
          }}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && floating.keys(e.key, "move")) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          <div>
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
            <h2>{title}</h2>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close panel"
          >
            <X size={20} />
          </button>
        </header>
        {children}
        {windowPreference &&
          !floating.mobile &&
          (["n", "s", "e", "w", "ne", "nw", "se", "sw"] as PanelEdge[]).map(
            (edge) => (
              <div
                key={edge}
                className={`panel-resize-handle resize-${edge}`}
                role="separator"
                aria-label={`Resize topic panel ${edge}`}
                tabIndex={0}
                onPointerDown={(e) => floating.start(e, edge)}
                onPointerMove={floating.move}
                onPointerUp={floating.end}
                onPointerCancel={floating.cancel}
                onKeyDown={(e) => {
                  if (floating.keys(e.key, edge)) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
              />
            ),
          )}
      </section>
    </div>
  );
}
export function ProgressBar({
  value,
  label = "Academic task progress",
}: {
  value: number | null;
  label?: string;
}) {
  return (
    <div
      className="progress-track"
      role={value === null ? undefined : "progressbar"}
      aria-label={label}
      aria-valuenow={value === null ? undefined : Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${value ?? 0}%` }} />
    </div>
  );
}
import { comparative, readingHouse, readingProgress, routeLevels } from "./mandatory-readings";

export function Checklist({
  world,
  level,
  data,
  onToggle,
  onClose,
  onEdit,
  onExam,
  onNext,
  relatedResearch,
  onPanelBounds,
  atExamDestination = false,
}: {
  world: World;
  level: Level;
  data: SaveData;
  onToggle: (l: Level, id: string, unit?: string[]) => void;
  onClose: () => void;
  onEdit: () => void;
  onExam: () => void;
  onNext: (id: string) => void;
  relatedResearch?: ReactNode;
  onPanelBounds?: PanelWindowPreference["onChange"];
  atExamDestination?: boolean;
}) {
  const resource = level.resource;
  const repository = resource?.kind === "repository" ? resource.url : null;
  const standaloneCompletion = resource?.kind === "completion";
  const house = readingHouse(level.id);
  const minimalPanel = repository || standaloneCompletion;
  const next = adjacentTopic(
    routeLevels(world.levels).map((topic) => topic.id),
    level.id,
    1,
  );
  const {
    done,
    total,
    percent: completion,
  } = requiredTaskProgress([level], data.progress);
  const percent = Math.round(completion ?? 0);
  const lesson = world.lectureBlocks?.find((b) => b.id === level.lectureBlockId);
  const academic = !!house || (!resource && hasLesson(lesson?.id));
  const readings = topicReadings(level);
  const mastered = readings.filter((r) => r.taskIds.every((id) => data.progress.tasks[id])).length;
  const introduction = level.introduction ?? lesson?.centralIdea ?? lesson?.overview;
  const detailedSlides = world.id === "cognitive-impairment-dementia";
  const filenames = [
    ...new Set(
      [
        level.source?.sourceFilename,
        lesson?.sourceFilename,
        ...level.tasks.map((t) => t.source?.sourceFilename),
      ].filter((name): name is string => !!name),
    ),
  ];
  return (
    <Modal
      title={level.title}
      eyebrow={minimalPanel || academic ? undefined : `TOPIC ${String(academicTopicNumber(world, level)).padStart(2, "0")}${resource ? "" : ` · ${lesson?.title ?? world.title}`}`}
      onClose={onClose}
      side
      windowPreference={
        onPanelBounds
          ? {
              bounds: data.settings.topicPanel,
              onChange: onPanelBounds,
            }
          : undefined
      }
    >
      <div className="panel-body">
        {house ? (
          <section className="reading-assignment" key={house.id}>
            <p>{house.book}</p>
            {house.page && <p>Starts on page {house.page}</p>}
            {house.worldId === comparative && <p>Complete any 2 of the 7 readings for this course.</p>}
            <div className="task-list academic-rows">
              {house.checks.map(check => {
                const checked = data.progress.readingScopes?.[check.id] === true;
                return (
                  <div key={check.id} className="task-entry">
                    <label className={`task-row ${checked ? "checked" : ""}`}>
                      <input type="checkbox" checked={checked} onChange={() => onToggle(level, check.id)} />
                      <span className="task-checkbox">{checked && <Check size={16} />}</span>
                      <span className="task-copy">
                        <strong>{check.label}</strong>
                        {check.included && <small>{check.included}</small>}
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>
            {house.exclusions && <>
              <strong>Excluded from the exam</strong>
              <ul>{house.exclusions.map(text => <li key={text}>{text}</li>)}</ul>
            </>}
          </section>
        ) : academic ? (
          <LessonProvider key={lesson?.id} id={lesson?.id}>
            <div className="task-list academic-rows">
              <StudyChecklist academic readings={readings.length ? readings : level.tasks.map(task=>({title:task.title,tasks:[task],taskIds:[task.id]}))}
                level={level} progress={data.progress} onToggle={onToggle} />
            </div>
          </LessonProvider>
        ) : <>
        {!resource && <><div className="completion-line">
          <span>
            {readings.length ? `${mastered}/${readings.length} learning units` : <>{done}/{total}{" "}
            {isProgrammingWorld(world)
              ? "required tasks"
              : "required subtopics"}</>}
          </span>
          <strong>{percent}%</strong>
        </div>
        <ProgressBar value={percent} /></>}
        {!!readings.length && readings.length !== total && (
          <small className="source-filename">Progress by source entry · {done}/{total}</small>
        )}
        {!resource && lesson && (introduction
          ? <p className="topic-introduction">{introduction}</p>
          : level.tasks.length > 1 && <p className="topic-introduction">
              {level.tasks[0].title} → {level.tasks.at(-1)?.title}
            </p>)}
        {!resource && lesson && level.source && (
          <details className="topic-sources" key={level.id}>
            <summary>
              {level.source.pdfPages
                ? pdfPageReference(level.source.pdfPages)
                : `Slides ${level.source.slideRange?.replaceAll("--", "–")}`}
              {level.source.mergedPdfPageStart && (
                <> · Merged PDF pp. {level.source.mergedPdfPageStart}–{level.source.mergedPdfPageEnd}</>
              )}
              {" · Source details"}
            </summary>
            {level.source.topicNumber && <p>Outline topic {level.source.topicNumber} · p. {level.source.outlinePage}</p>}
            {filenames.map((name) => <p key={name}>{name}</p>)}
            {lesson.instructor && <p>
              {lesson.instructor.startsWith("Instructor") ? lesson.instructor : `Instructor · ${lesson.instructor}`}
            </p>}
            {world.source?.slideNumberConvention && <p>{world.source.slideNumberConvention}</p>}
          </details>
        )}
        {repository && <a className="button" href={repository} target="_blank" rel="noopener noreferrer">GitHub repository</a>}
        {resource?.kind === "reading" && <p className="source-filename">{resource.purpose}</p>}
        {resource?.kind === "reading" && relatedResearch}
        {level.deadline && (
          <p className="source-filename">
            {level.deadline.certainty === "tentative" ? "Tentative deadline" : "Reported deadline"} · {level.deadline.label}
          </p>
        )}
        {world.id === "programming-cs" && level.note?.split("\n\n").map((paragraph) => (
          <p className="source-convention" key={paragraph}>{paragraph}</p>
        ))}

        <div className="task-list">
          {readings.length ? (
            <StudyChecklist readings={readings} level={level} progress={data.progress} onToggle={onToggle} />
          ) : level.tasks.map((task) => {
            const checked = !!data.progress.tasks[task.id];
            return (
              <div className="task-entry" key={task.id} data-task-id={task.id}>
                <label className={`task-row ${checked ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(level, task.id)}
                  />
                  <span className="task-checkbox">
                    {checked ? <Check size={16} /> : null}
                  </span>
                  <span className="task-copy">
                    <strong>
                      {level.id === "human-language-field-work-report"
                        ? "Check this box when you have completed the assignment."
                        : repository && !checked ? "Not completed" : task.title}
                    </strong>
                    {resource?.kind === "videos" && <small>{checked ? "Watched" : "Mark as watched"}</small>}
                    {(task.source?.slideClassification || task.source?.isVisualOrTransition) && (
                      <small className="slide-kind">
                        {task.source.slideClassification ??
                          "Visual / transition slide · consult the original presentation"}
                      </small>
                    )}
                    {task.source && (
                      <small className="task-source">
                        {task.source.originalOnly
                          ? `Original · ${task.source.sourceFilename} · ${task.source.slideRange}`
                          : task.source.pdfPages
                          ? pdfPageReference(task.source.pdfPages)
                          : task.source.slideLabel
                          ? `Slide ${task.source.slideLabel} · Merged PDF p. ${task.source.mergedPdfPage}`
                          : detailedSlides
                            ? `Slide ${task.source.slideNumber} · Outline p. ${task.source.outlinePage}`
                            : `${task.source.subtopicNumber} · Slides ${task.source.slideRange}`}
                      </small>
                    )}
                    {!detailedSlides && task.description && <small className="task-source-note">{task.description}</small>}
                    {!task.required && (
                      <small>Optional · excluded from academic progress</small>
                    )}
                    {task.provisionalTitle && (
                      <small>Provisional name · editable in curriculum</small>
                    )}
                  </span>
                </label>
                {lesson && !!task.source?.notes?.length && (
                  <details className="slide-notes">
                    <summary>Slide notes</summary>
                    {task.source.notes.map((note, i) => <p key={i}>{note}</p>)}
                  </details>
                )}

                {detailedSlides && task.description && (
                  <details className="slide-notes dementia-slide-notes">
                    <summary>Slide content</summary>
                    <p>{task.description}</p>
                    {!!task.source?.visualMaterial?.length && (
                      <CourseVisual taskId={task.id} caption={`Slide ${task.source.slideNumber} · ${task.title}`} />
                    )}
                  </details>
                )}
                {resource?.kind === "videos" && task.url && (
                  <a className="text-button" href={task.url} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${task.title}`}>Watch video</a>
                )}
                {!resource && filenames.length > 1 && task.source?.sourceFilename && (
                  <p className="source-filename">
                    {task.source.sourceFilename}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {!resource && relatedResearch}
        {!resource && isComplete(level, data.progress) && (
          <div className="success-note">
            <CheckCheck size={20} />
            <span>Topic complete.</span>
          </div>
        )}
        {!resource && !next &&
          world.hasFinalExam !== false &&
          !atExamDestination &&
          world.levels.filter(countsTowardCourseProgress).every((topic) => isComplete(topic, data.progress)) &&
          (!readingProgress(world.id, data.progress).total || metrics(world, data.progress).percent === 100) && (
            <button
              className="button primary full-width continue-journey"
              onClick={() => onNext("$exam")}
            >
              Visit Final Exam Gate
            </button>
          )}
        {level.type === "final_challenge" && (
          <div className="note">
            <Flag size={19} />
            <p>
              Preparation and exam results are tracked separately. Completing
              this task won’t mark your exam as passed.
              <button className="text-button" onClick={onExam}>
                Manage exam status
              </button>
            </p>
          </div>
        )}
        {!resource && <button className="text-button" onClick={onEdit}>
          Edit lesson and task names
        </button>}
        </>}
      </div>
      {!minimalPanel && <footer className="panel-footer">
        {!academic && <span className="save-indicator"><span />Autosave enabled</span>}
        {next ? (
          <button className="button primary" onClick={() => onNext(next)}>
            {readingHouse(next) ? "Next Reading" : "Next Topic"} <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button className="button" onClick={onClose}>
            Close Topic
          </button>
        )}
      </footer>}
    </Modal>
  );
}
export function pdfPageReference(pages: string) {
  return `PDF ${/^\d+$/.test(pages) ? "p." : "pp."} ${pages}`;
}
function ExamSchedule({ exam, registered }: { exam: Exam | null; registered: boolean }) {
  const date = exam?.date;
  const opens = exam?.registrationOpens;
  const closes = exam?.registrationCloses;
  const state = exam ? registrationState(exam, registered) : null;
  return (
    <div className="exam-schedule">
      <p>Exam date: {date ? formatDate(date, true) : "Unknown"}</p>
      <p className="registration-dates">
        <span>
          Exam registration date: {opens && closes
            ? `${formatDate(opens, true)} – ${formatDate(closes, true)}`
            : opens
              ? `Opens ${formatDate(opens, true)} · closing date unknown`
              : closes
                ? `Closes ${formatDate(closes, true)} · opening date unknown`
                : "Unknown"}
        </span>
        {state && (
          <span className={`status-tag ${state === "Open" || state === "Marked registered" ? "positive" : ""}`}>
            {state}
          </span>
        )}
      </p>
      {examContact && (!date || !opens || !closes) && (
        <p className="exam-contact">
          Would you like to have the examination dates added or updated? Please email Nikola at{" "}
          <a href={"mailto:" + examContact}>{examContact}</a>.
        </p>
      )}
    </div>
  );
}

export function Calendar({
  data,
  onChange,
  onClose,
  focusId,
  subjectIds,
}: {
  data: SaveData;
  onChange: (d: SaveData) => void;
  onClose: () => void;
  focusId?: string;
  subjectIds?: string[];
}) {
  const [editing, setEditing] = useState<string | null>(null),
    [error, setError] = useState("");
  const focus = useRef<HTMLElement>(null);
  useEffect(() => {
    focus.current?.scrollIntoView({ block: "center" });
  }, []);
  const examWorlds = data.curriculum.worlds.filter((w) => !subjectIds || subjectIds.includes(w.id));
  return (
    <Modal
      title="Exam calendar"
      onClose={onClose}
      wide
    >
      <div className="panel-body">
        <div className="calendar-list">
          {!examWorlds.length && <p>No courses selected.</p>}
          {examWorlds.map((w) => {
              const exam = effectiveExam(w, data.progress),
                date = exam?.date,
                hasExam = w.hasFinalExam !== false;
              return (
                <article
                  ref={w.id === focusId ? focus : undefined}
                  key={w.id}
                  className="exam-row"
                >
                  {date && <div className="exam-date" aria-hidden="true">
                    <strong>
                      {new Date(date + "T12:00:00Z").getUTCDate()}
                    </strong>
                    <span>
                      {formatDate(date).split(" ")[1]}{" "}
                      {date.slice(0, 4)}
                    </span>
                  </div>}
                  <div className="exam-content">
                    <div className="exam-top">
                      <div>
                        {date && <span className="eyebrow">{countdown(date)}</span>}
                        <h3>{w.title}</h3>
                      </div>
                      {hasExam && <button
                        className="text-button"
                        onClick={() => {
                          setEditing(editing === w.id ? null : w.id);
                          setError("");
                        }}
                      >
                        Edit dates
                      </button>}
                    </div>
                    {hasExam
                      ? <ExamSchedule exam={exam} registered={!!data.progress.registered[w.id]} />
                      : <p className="registration-dates">This course has no final examination.</p>}
                    {w.examFormat && (
                      <section className="exam-components" aria-label="Oral examination components">
                        <strong>{w.examFormat.kind} examination</strong>
                        <ul>
                          {w.examFormat.components.map((component) => (
                            <li key={component.title}>
                              {component.title} · {component.credits} ECTS · minimum {component.minimumGrade}/30
                            </li>
                          ))}
                        </ul>
                        <p>{w.examFormat.gradeRule}</p>
                      </section>
                    )}
                    {w.assessmentSummary && <p className="registration-dates">{w.assessmentSummary}</p>}
                    {hasExam && <div className="exam-fields">
                      <label className="check-field">
                        <input
                          type="checkbox"
                          checked={!!data.progress.registered[w.id]}
                          onChange={(e) =>
                            onChange({
                              ...data,
                              progress: {
                                ...data.progress,
                                registered: {
                                  ...data.progress.registered,
                                  [w.id]: e.target.checked,
                                },
                              },
                            })
                          }
                        />
                        Exam registration completed
                      </label>
                      <label className="select-field">
                        Exam status
                        <select
                          value={data.progress.exams[w.id] ?? "pending"}
                          onChange={(e) =>
                            onChange({
                              ...data,
                              progress: {
                                ...data.progress,
                                exams: {
                                  ...data.progress.exams,
                                  [w.id]: e.target.value as ExamStatus,
                                },
                              },
                            })
                          }
                        >
                          <option value="pending">Pending</option>
                          <option value="taken">Taken</option>
                          <option value="passed">Passed</option>
                        </select>
                      </label>
                    </div>}
                    {hasExam && editing === w.id && (
                      <form
                        className="date-editor"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          try {
                            const updated = examSchema.parse({
                              ...exam,
                              date: f.get("date") || w.exam?.date,
                              registrationOpens: f.get("opens") || w.exam?.registrationOpens,
                              registrationCloses: f.get("closes") || w.exam?.registrationCloses,
                            });
                            onChange({
                              ...data,
                              progress: {
                                ...data.progress,
                                dateOverrides: {
                                  ...data.progress.dateOverrides,
                                  [w.id]: updated,
                                },
                              },
                            });
                            setEditing(null);
                            setError("");
                          } catch (e) {
                            setError(readableError(e));
                          }
                        }}
                      >
                        <label>
                          Exam date
                          <input
                            type="date"
                            name="date"
                            defaultValue={exam?.date ?? undefined}
                          />
                        </label>
                        <label>
                          Registration opens
                          <input
                            type="date"
                            name="opens"
                            defaultValue={exam?.registrationOpens ?? undefined}
                          />
                        </label>
                        <label>
                          Registration closes
                          <input
                            type="date"
                            name="closes"
                            defaultValue={exam?.registrationCloses ?? undefined}
                          />
                        </label>
                        <button className="button primary" type="submit">
                          Save dates
                        </button>
                        {error && (
                          <p role="alert" className="error">
                            {error}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                </article>
              );
            })}
        </div>
      </div>
    </Modal>
  );
}
export function SettingsPanel({
  onProfiles,
  data,
  onChange,
  onClose,
}: {
  data: SaveData;
  onProfiles: () => void;
  onChange: (d: SaveData) => void;
  onClose: () => void;
}) {
  const settings = data.settings;
  return (
    <Modal
      title="Settings"
      eyebrow="SETTINGS & SAVED PROGRESS"
      onClose={onClose}
    >
      <div className="panel-body">
        <h3>Experience</h3>
        <label className="setting-row">
          <span>
            Graphics quality
            <small>Low uses fewer particles and disables shadows.</small>
          </span>
          <select
            value={settings.quality}
            onChange={(e) =>
              onChange({
                ...data,
                settings: {
                  ...settings,
                  quality: e.target.value as "low" | "high",
                },
              })
            }
          >
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="setting-row">
          <span>
            Reduced motion<small>Instant camera and explorer movement.</small>
          </span>
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) =>
              onChange({
                ...data,
                settings: { ...settings, reducedMotion: e.target.checked },
              })
            }
          />
        </label>
        <label className="setting-row">
          <span>
            Accessible list view
            <small>All study controls, without WebGL.</small>
          </span>
          <input
            type="checkbox"
            checked={settings.listMode}
            onChange={(e) =>
              onChange({
                ...data,
                settings: { ...settings, listMode: e.target.checked },
              })
            }
          />
        </label>
        <h3 className="section-title">Profile & backups</h3>
        <button className="button" onClick={onProfiles}>
          Manage profile and backups
        </button>
        <p className="muted">
          Saved in this browser at this address. Export a backup before clearing
          browser data or changing devices.
        </p>
        <h3 className="section-title">Map controls</h3>
        <p className="muted">
          Drag to pan · Right-drag or Shift-drag to rotate and tilt · Scroll or pinch to zoom
          <br />
          Touch: drag to pan · Twist two fingers to rotate · Slide both up or down to tilt
          <br />
          Click or tap to select · ↑ ↓ ← → Walk
          <br />
          Number keys: enter a world · H: overworld · L: list view
          <br />
          Tab to navigate controls · Escape to close a panel
          <br />
          At a Research and Quiz Hub choose Open Research Papers or Lesson Quiz.
        </p>
      </div>
    </Modal>
  );
}
function uniqueId(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}
export function CurriculumEditor({
  data,
  worldId,
  onSave,
  onClose,
}: {
  data: SaveData;
  worldId: string;
  onSave: (d: SaveData) => void;
  onClose: () => void;
}) {
  const original = data.curriculum.worlds.find((w) => w.id === worldId)!;
  const [draft, setDraft] = useState<World>(() => structuredClone(original)),
    [mode, setMode] = useState<"editor" | "json">("editor"),
    [json, setJson] = useState(JSON.stringify(original, null, 2)),
    [error, setError] = useState(""),
    [preview, setPreview] = useState<MergePreview | null>(null);
  const changeLevel = (id: string, fn: (l: Level) => Level) => {
    setDraft((d) => ({
      ...d,
      levels: d.levels.map((l) => (l.id === id ? fn(l) : l)),
    }));
    setPreview(null);
  };
  const prepare = () => {
    try {
      const input =
        mode === "json"
          ? JSON.parse(json)
          : synchronizeRegions({
              ...draft,
              syllabusStatus: draft.levels.length ? "ready" : "pending",
              levels: draft.levels.map((l, i) => ({ ...l, order: i + 1 })),
            });
      setPreview(previewImport(data, input, worldId));
      setError("");
    } catch (e) {
      setError(readableError(e));
      setPreview(null);
    }
  };
  return (
    <Modal
      title="Shape your next chapter"
      eyebrow={original.title}
      onClose={onClose}
      wide
    >
      <div className="panel-body">
        <div className="editor-intro">
          <p className="muted">
            Stable IDs keep your progress attached to the right tasks. Names and
            order can change safely. Changes stay here until you review and
            save.
          </p>
          <div className="segmented">
            <button
              className={mode === "editor" ? "active" : ""}
              onClick={() => {
                if (mode === "json") {
                  try {
                    const value = JSON.parse(json);
                    setDraft(worldSchema.parse(value.world ?? value));
                  } catch {
                    setError(
                      "Fix the JSON before switching to the lesson editor.",
                    );
                    return;
                  }
                }
                setMode("editor");
                setPreview(null);
              }}
            >
              Lesson editor
            </button>
            <button
              className={mode === "json" ? "active" : ""}
              onClick={() => {
                setJson(JSON.stringify(synchronizeRegions(draft), null, 2));
                setMode("json");
                setPreview(null);
              }}
            >
              JSON import
            </button>
          </div>
        </div>
        {mode === "json" ? (
          <>
            <div className="button-row">
              <label className="button file-button">
                <Upload size={16} />
                Load world JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setJson(await f.text());
                      setPreview(null);
                    }
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                className="button"
                onClick={() => exportFile(draft, `${worldId}.json`)}
              >
                <FileJson size={16} />
                Export world
              </button>
            </div>
            <label className="json-label">
              World JSON
              <textarea
                className="json-editor"
                spellCheck={false}
                value={json}
                onChange={(e) => {
                  setJson(e.target.value);
                  setPreview(null);
                }}
              />
            </label>
          </>
        ) : (
          <div className="lesson-editor">
            {!draft.levels.length && (
              <div className="empty-editor">
                <Flag size={30} />
                <h3>A world of possibilities.</h3>
                <p>Add your real lessons below, or import a world JSON file.</p>
              </div>
            )}
            {draft.levels.map((level, index) => (
              <article key={level.id} className="edit-lesson">
                <div className="edit-lesson-header">
                  <span className="lesson-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <label className="sr-only" htmlFor={level.id}>
                    Lesson name
                  </label>
                  <input
                    id={level.id}
                    value={level.title}
                    onChange={(e) =>
                      changeLevel(level.id, (l) => ({
                        ...l,
                        title: e.target.value,
                      }))
                    }
                  />
                  <button
                    className="icon-button"
                    aria-label={`Move ${level.title} up`}
                    disabled={index === 0}
                    onClick={() => {
                      const levels = [...draft.levels];
                      [levels[index - 1], levels[index]] = [
                        levels[index],
                        levels[index - 1],
                      ];
                      setDraft({ ...draft, levels });
                      setPreview(null);
                    }}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Move ${level.title} down`}
                    disabled={index === draft.levels.length - 1}
                    onClick={() => {
                      const levels = [...draft.levels];
                      [levels[index + 1], levels[index]] = [
                        levels[index],
                        levels[index + 1],
                      ];
                      setDraft({ ...draft, levels });
                      setPreview(null);
                    }}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    className="icon-button danger"
                    aria-label={`Remove ${level.title}`}
                    onClick={() => {
                      setDraft({
                        ...draft,
                        levels: draft.levels
                          .filter((l) => l.id !== level.id)
                          .map((l) => ({
                            ...l,
                            prerequisiteLevelIds: l.prerequisiteLevelIds.filter(
                              (id) => id !== level.id,
                            ),
                            tasks: l.tasks.map((t) => ({
                              ...t,
                              prerequisiteTaskIds: t.prerequisiteTaskIds.filter(
                                (id) => !level.tasks.some((t) => t.id === id),
                              ),
                            })),
                          })),
                      });
                      setPreview(null);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {draft.lectureBlocks?.length ? (
                  <label className="editor-region">
                    Lesson
                    <select
                      value={
                        level.lectureBlockId ?? draft.lectureBlocks.at(-1)!.id
                      }
                      onChange={(e) =>
                        changeLevel(level.id, (l) => ({
                          ...l,
                          lectureBlockId: e.target.value,
                        }))
                      }
                    >
                      {draft.lectureBlocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="edit-tasks">
                  {level.tasks.map((task, ti) => (
                    <div key={task.id} className="edit-task">
                      <span>{ti + 1}</span>
                      <input
                        aria-label={`Task name ${ti + 1} in ${level.title}`}
                        value={task.title}
                        onChange={(e) =>
                          changeLevel(level.id, (l) => ({
                            ...l,
                            tasks: l.tasks.map((t) =>
                              t.id === task.id
                                ? { ...t, title: e.target.value }
                                : t,
                            ),
                          }))
                        }
                      />
                      <button
                        className="icon-button"
                        disabled={ti === 0}
                        aria-label={`Move ${task.title} up`}
                        onClick={() =>
                          changeLevel(level.id, (l) => {
                            const tasks = [...l.tasks];
                            [tasks[ti - 1], tasks[ti]] = [
                              tasks[ti],
                              tasks[ti - 1],
                            ];
                            return { ...l, tasks };
                          })
                        }
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        className="icon-button danger"
                        aria-label={`Remove task ${task.title}`}
                        onClick={() => {
                          setDraft({
                            ...draft,
                            levels: draft.levels.map((l) => ({
                              ...l,
                              tasks: l.tasks
                                .filter((t) => t.id !== task.id)
                                .map((t) => ({
                                  ...t,
                                  prerequisiteTaskIds:
                                    t.prerequisiteTaskIds.filter(
                                      (id) => id !== task.id,
                                    ),
                                })),
                            })),
                          });
                          setPreview(null);
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    className="text-button"
                    onClick={() =>
                      changeLevel(level.id, (l) => ({
                        ...l,
                        tasks: [
                          ...l.tasks,
                          {
                            id: uniqueId(`${worldId}-task`),
                            title: "New sublesson",
                            required: true,
                            prerequisiteTaskIds: [],
                          },
                        ],
                      }))
                    }
                  >
                    <Plus size={14} />
                    Add sublesson
                  </button>
                </div>
                <details className="prereq-editor">
                  <summary>Prerequisites & stable ID</summary>
                  <code>{level.id}</code>
                  <p className="fine-print">
                    Prerequisites record the suggested learning sequence. They
                    do not restrict access or completion. Reordering changes
                    display order.
                  </p>
                  <div className="prereq-choices">
                    {draft.levels
                      .filter((l) => l.id !== level.id)
                      .map((l) => (
                        <label key={l.id}>
                          <input
                            type="checkbox"
                            checked={level.prerequisiteLevelIds.includes(l.id)}
                            onChange={(e) =>
                              changeLevel(level.id, (old) => ({
                                ...old,
                                prerequisiteLevelIds: e.target.checked
                                  ? [...old.prerequisiteLevelIds, l.id]
                                  : old.prerequisiteLevelIds.filter(
                                      (id) => id !== l.id,
                                    ),
                              }))
                            }
                          />
                          {l.title}
                        </label>
                      ))}
                  </div>
                </details>
              </article>
            ))}
            <button
              className="button add-lesson"
              onClick={() => {
                const previous = draft.levels
                  .filter((l) => l.type !== "certificate_collection")
                  .at(-1);
                setDraft({
                  ...draft,
                  syllabusStatus: "ready",
                  levels: [
                    ...draft.levels,
                    {
                      id: uniqueId(`${worldId}-lesson`),
                      title: "New lesson",
                      order: draft.levels.length + 1,
                      type: "lesson",
                      prerequisiteLevelIds: previous ? [previous.id] : [],
                      tasks: [
                        {
                          id: uniqueId(`${worldId}-task`),
                          title: "New sublesson",
                          required: true,
                          prerequisiteTaskIds: [],
                        },
                      ],
                    },
                  ],
                });
                setPreview(null);
              }}
            >
              <Plus size={17} />
              Add lesson
            </button>
          </div>
        )}
        {error && (
          <pre className="error" role="alert">
            {error}
          </pre>
        )}
        {preview && (
          <div className="merge-preview">
            <h3>Review curriculum changes</h3>
            <p>
              {preview.added.length} new items · {preview.renamed.length}{" "}
              renamed · {preview.removed.length} removed
            </p>
            <p>
              Existing task IDs keep their saved progress. Other worlds,
              registration and exam results stay intact.
            </p>
            {preview.removed.length > 0 && (
              <>
                <p className="warning">
                  Removed items or changed IDs leave the visible syllabus. Their
                  saved completion records are retained for recovery by ID.
                  Confirm these removals before saving:
                </p>
                <ul>
                  {preview.removed.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </>
            )}
            <button
              className="button primary"
              onClick={() => {
                onSave(preview.next);
                onClose();
              }}
            >
              <Save size={16} />
              {preview.removed.length
                ? "Confirm removals and save"
                : "Confirm and save curriculum"}
            </button>
          </div>
        )}
      </div>
      <footer className="panel-footer">
        <span className="fine-print">
          {metrics(original, data.progress).done} completed tasks protected by
          ID
        </span>
        <button className="button primary" onClick={prepare}>
          Review changes
        </button>
      </footer>
    </Modal>
  );
}
import { synchronizeRegions } from "./regions";
