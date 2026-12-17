import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { material, StudyImage } from "./online/delivery";
import { optionalCoursePackage } from "./course-content";
import type { SaveData, Progress } from "./domain";
import { archiveTarget, workKey, type WorkInfo } from "./archive-model";
import {
  questionSet,
  recordAttempt,
  selectedPages,
  slideReference,
  sourceURL,
  type Difficulty,
  type Lesson,
  type Page,
  type Work,
} from "./lesson-model";
import { StudyDialog, Viewer } from "./lesson-viewer";
import "./lesson-library.css";

const library = (optionalCoursePackage("lessonLibrary") ?? {}) as Record<
  string,
  string
>;
const supplements = (optionalCoursePackage("sourceSupplements") ??
  {}) as Record<string, string>;
const books = new Map<string, Promise<Lesson>>();
function fetchBook(id: string) {
  if (!books.has(id))
    books.set(
      id,
      material("/__study/lesson/" + id, AbortSignal.timeout(15000))
        .then(async (r) => {
          if (!r.ok) throw Error();
          const lesson = (await r.json()) as Lesson;
          if (
            lesson.id !== id ||
            !lesson.version ||
            !Array.isArray(lesson.sequence) ||
            !Array.isArray(lesson.quiz) ||
            !Array.isArray(lesson.sources) ||
            (Object.hasOwn(library, id) && !lesson.quiz.length) ||
            lesson.version !==
              (r.headers.get("X-Study-Version") ??
                library[id] ??
                supplements[id])
          )
            throw Error("Reload the updated lesson");
          return lesson;
        })
        .finally(() => {
          books.delete(id);
        }),
    );
  return books.get(id)!;
}

type Session = {
  progress: Progress;
  research: SaveData["research"];
  quiz?: (id: string) => void;
  openCard: (id: string) => void;
  change: (update: (p: Progress) => Progress) => void;
};
const SessionContext = createContext<Session | null>(null);
const SelectedCard = createContext<((id: string) => void) | undefined>(
  undefined,
);
export function LessonSession({
  progress,
  research,
  openCard,
  save,
  children,
}: {
  progress: Progress;
  research: SaveData["research"];
  openCard: (id: string) => void;
  save: Dispatch<SetStateAction<SaveData>>;
  children: ReactNode;
}) {
  const [quiz, setQuiz] = useState<string>();
  return (
    <SessionContext.Provider
      value={{
        progress,
        quiz: setQuiz,
        research,
        openCard,
        change: (update) =>
          save((d) => ({ ...d, progress: update(d.progress) })),
      }}
    >
      {children}
      {quiz && (
        <LessonProvider
          key={quiz}
          id={quiz}
          cancel={() => setQuiz(undefined)}
          modal
        >
          <QuizLoader close={() => setQuiz(undefined)} />
        </LessonProvider>
      )}
    </SessionContext.Provider>
  );
}
const BookContext = createContext<Lesson | null>(null);
export function LessonProvider({
  id,
  children,
  cancel,
  modal,
}: {
  modal?: boolean | string;
  cancel?: () => void;
  id?: string;
  children: ReactNode;
}) {
  const [book, setBook] = useState<Lesson | null>(null),
    [failed, fail] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (!id || (!Object.hasOwn(library, id) && !Object.hasOwn(supplements, id)))
      return;
    let live = true;
    void fetchBook(id).then(
      (b) => {
        if (live) {
          fail("");
          setBook(b);
        }
      },
      () => {
        if (live) fail(id);
      },
    );
    return () => {
      live = false;
    };
  }, [id, attempt]);
  const content = (
    <BookContext.Provider value={book?.id === id ? book : null}>
      {id && failed === id ? (
        <p role="alert">
          This lesson is temporarily unavailable.{" "}
          <button
            className="study-link"
            onClick={() => {
              fail("");
              retry((n) => n + 1);
            }}
          >
            Retry
          </button>
          {cancel && (
            <button className="study-link" onClick={cancel}>
              Cancel
            </button>
          )}
        </p>
      ) : null}
      {(!cancel || failed !== id) && children}
    </BookContext.Provider>
  );
  return modal && cancel && book?.id !== id ? (
    <StudyDialog
      title={typeof modal === "string" ? modal : "Lesson Quiz"}
      close={cancel}
    >
      <div className="study-body">{content}</div>
    </StudyDialog>
  ) : (
    content
  );
}
function View({
  lesson,
  pages,
  children,
  reading = false,
}: {
  lesson: Lesson;
  pages: Page[];
  children: ReactNode;
  reading?: boolean;
}) {
  const [show, setShow] = useState(false);
  return pages.length ? (
    <>
      <button className="study-link" onClick={() => setShow(true)}>
        {children}
      </button>
      {show && (
        <Viewer
          pages={pages}
          lesson={lesson}
          reading={reading}
          close={() => setShow(false)}
        />
      )}
    </>
  ) : null;
}
export function hasLesson(id?: string) {
  return !!id && Object.hasOwn(library, id);
}
export function SlideAccess({
  ids,
  additionalSlides = [],
}: {
  ids: string[];
  additionalSlides?: number[];
}) {
  const book = useContext(BookContext);
  if (!book) return null;
  const pages = selectedPages(book, ids, additionalSlides);
  if (!pages.length) return <small>Slides unavailable</small>;
  return (
    <div className="slide-access">
      <small>
        {slideReference(
          pages,
          book.sources.find((s) => s.id === pages[0].id)?.format ?? "pdf",
        )}
      </small>
      <View lesson={book} pages={pages}>
        View Slide
      </View>
    </div>
  );
}
function OtherVersions({ book }: { book: Lesson }) {
  return (
    <>
      {Object.entries(book.alternates ?? {}).map(([id, pages]) => (
        <View key={id} lesson={book} reading pages={pages}>
          Alternate version · {book.sources.find((s) => s.id === id)?.name}
        </View>
      ))}
    </>
  );
}
const status = {
  required: "Required reading",
  optional: "Optional reading",
  unknown: "Unconfirmed status",
  cited: "Cited in slides",
};
function SourceWork({
  lesson,
  work: w,
  subset,
}: {
  lesson: Lesson;
  work: Work;
  subset?: Set<number>;
}) {
  const session = useContext(SessionContext);
  const target = archiveTarget(w);
  const select = useContext(SelectedCard) ?? session?.openCard;
  const reading = lesson.sources.find((s) => s.id === w.reading);
  const cited = w.occurrences.filter(
    (c) => !subset || (!c.alternate && subset.has(c.page)),
  );
  const attributions = cited.filter((c) => !c.contextOnly);
  const candidate =
    attributions.length > 0 &&
    attributions.every(
      (c) =>
        c.method === "OCR candidate" || c.method.startsWith("index mapping"),
    );
  return (
    <details className="study-work">
      <summary>
        <small>
          {cited.length && cited.every((c) => c.contextOnly) && !reading
            ? "Related research"
            : candidate && !reading
              ? "Unconfirmed attribution"
              : status[w.status]}
          {w.reading && attributions.length
            ? candidate
              ? " · Unconfirmed attribution"
              : " · Cited in slides"
            : ""}{" "}
          · {w.kind.replaceAll("_", " ")}
        </small>
        {w.title}
      </summary>
      {w.authors && (
        <p>
          {w.authors} {w.year}
        </p>
      )}
      {w.reason && <p>{w.reason}</p>}
      {w.scope && <p>{w.scope}</p>}
      {w.summary && (
        <p>
          <b>Reading</b> · {w.summary}
        </p>
      )}
      {reading?.count ? (
        <>
          <View
            lesson={lesson}
            reading
            pages={(w.pages?.length ? w.pages : [1]).map((page) => ({
              id: reading.id,
              page,
            }))}
          >
            {w.kind === "Reading list" ? "Open reading list" : "Open reading"}
          </View>
        </>
      ) : (
        <p>{reading?.error ?? "No local full text."}</p>
      )}
      {w.doi && /^10\.\d{4,9}\//.test(w.doi) && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={"https://doi.org/" + w.doi}
        >
          DOI · {w.doi}
        </a>
      )}
      {!w.doi && w.printedIdentifier && (
        <small>Unverified identifier · {w.printedIdentifier}</small>
      )}
      {w.authority?.startsWith("https://") && (
        <a target="_blank" rel="noopener noreferrer" href={w.authority}>
          {" "}
          ·{" "}
          {w.authority.startsWith("https://pubmed.ncbi.nlm.nih.gov/")
            ? "PubMed"
            : "Publication record"}
        </a>
      )}
      {session && select && target && (
        <button
          type="button"
          className="study-link"
          onClick={() => select(target)}
        >
          Open in Research Archive
        </button>
      )}
      {cited.map((c) => (
        <div className="study-quote" key={c.id}>
          <View
            lesson={lesson}
            reading={c.alternate}
            pages={[
              (c.alternate ? lesson.alternates![c.sourceId] : lesson.sequence)[
                c.page - 1
              ],
            ]}
          >
            {c.contextOnly ? "View context" : "View citation"} ·{" "}
            {c.alternate ? "Alternate " : ""}
            {c.sourcePage}
          </View>
          <p>{c.text}</p>
        </div>
      ))}
    </details>
  );
}
export function ReadingAccess({
  work,
  label,
}: {
  work: WorkInfo;
  label: string;
}) {
  const [open, show] = useState(false);
  const close = () => show(false);
  if (!hasLesson(work.lesson)) return null;
  return (
    <>
      <button className="button primary" onClick={() => show(true)}>
        {label}
      </button>
      {open && (
        <LessonProvider id={work.lesson} cancel={close} modal="Reading">
          <ReadingPages work={work} close={close} />
        </LessonProvider>
      )}
    </>
  );
}
function ReadingPages({ work, close }: { work: WorkInfo; close: () => void }) {
  const book = useContext(BookContext);
  if (!book)
    return (
      <button className="study-link" onClick={close}>
        Loading reading · Cancel
      </button>
    );
  const source = book.works.find(
    (w) =>
      w.id === work.id &&
      workKey(w) === workKey(work) &&
      w.reading === work.reading,
  );
  const file = book.sources.find((s) => s.id === source?.reading);
  if (!file?.count)
    return (
      <StudyDialog title="Reading" close={close}>
        <p>This reading is currently unavailable.</p>
      </StudyDialog>
    );
  return (
    <Viewer
      lesson={book}
      reading
      close={close}
      pages={Array.from({ length: file.count }, (_, i) => ({
        id: file.id,
        page: i + 1,
      }))}
    />
  );
}
function Questions({ lesson, close }: { lesson: Lesson; close: () => void }) {
  const { progress, change } = useContext(SessionContext)!;
  const [attempt, start] = useState<{
    key: string;
    set: ReturnType<typeof questionSet>;
    answers: number[];
    done: boolean;
  } | null>(null);
  const [index, next] = useState(0);
  const item = attempt?.set[index],
    current = item?.question;
  const answer = attempt?.answers[index];
  const [figures, update] = useState<Record<number, boolean>>({});
  const [revision, retry] = useState(0);
  const missing = current?.figures?.some((n) => figures[n] === false);
  const waiting = current?.figures?.some((n) => figures[n] === undefined);
  useEffect(() => {
    if (!current?.figures || !waiting || missing) return;
    const timer = setTimeout(
      () =>
        update((old) =>
          Object.fromEntries(current.figures!.map((n) => [n, old[n] ?? false])),
        ),
      65000,
    );
    return () => clearTimeout(timer);
  }, [current, waiting, missing, revision]);
  const score =
    attempt?.answers.filter((a, i) => a === attempt.set[i].question.answer)
      .length ?? 0;
  return (
    <StudyDialog title={lesson.title} close={close}>
      <div
        className="study-body"
        key={!attempt || attempt.done ? "results" : index}
      >
        <small>Lesson Quiz</small>
        {!attempt || attempt.done ? (
          <>
            {attempt?.done && (
              <h2>
                {score} / {attempt.set.length} correct
              </h2>
            )}
            {(["Easy", "Medium", "Difficult"] as const).map(
              (level: Difficulty) => {
                const key = lesson.id + "-" + level + "-" + lesson.version;
                const result = progress.quizzes?.[key],
                  count = lesson.quiz.filter((q) => q.level === level).length;
                return (
                  <button
                    className="quiz-choice"
                    key={level}
                    disabled={!count}
                    onClick={() => {
                      update({});
                      next(0);
                      start({
                        key,
                        set: questionSet(lesson, level, result?.attempts ?? 0),
                        answers: [],
                        done: false,
                      });
                    }}
                  >
                    <strong>{level}</strong> ·{" "}
                    {count
                      ? Math.min(count, 5) + " questions"
                      : "Awaiting slide evidence"}
                    {result && (
                      <small>
                        Latest {result.latest}/{result.total} · Best{" "}
                        {result.best}/{result.total} · {result.attempts}{" "}
                        {result.attempts === 1 ? "attempt" : "attempts"}
                      </small>
                    )}
                  </button>
                );
              },
            )}
            {lesson.gap && <p>{lesson.gap}</p>}
            <small>
              Practice only. Your course and research scores stay separate.
            </small>
          </>
        ) : (
          item &&
          current && (
            <>
              <small>
                {current.level} · {index + 1} / {attempt.set.length}
              </small>
              <h2>{current.prompt}</h2>
              {missing ? (
                <p role="alert">
                  Figure unavailable. This attempt hasn’t been scored.{" "}
                  <button
                    className="study-link"
                    onClick={() => {
                      update({});
                      retry((n) => n + 1);
                    }}
                  >
                    Retry
                  </button>
                </p>
              ) : (
                current.figures?.map((n) => {
                  const page = lesson.sequence[n - 1];
                  const file = lesson.sources.find((s) => s.id === page.id)!;
                  return (
                    <View
                      key={revision + "-" + n}
                      lesson={lesson}
                      pages={[page]}
                    >
                      <StudyImage
                        className="quiz-figure"
                        onLoad={() => update((old) => ({ ...old, [n]: true }))}
                        onError={() =>
                          update((old) => ({ ...old, [n]: false }))
                        }
                        src={sourceURL(file, page.page)}
                        alt={
                          "Enlarge original figure · " +
                          file.name +
                          " · " +
                          page.page
                        }
                      />
                    </View>
                  );
                })
              )}
              {item.choices.map((j) => (
                <button
                  key={j}
                  className={
                    "quiz-choice" +
                    (answer === undefined
                      ? ""
                      : j === current.answer
                        ? " correct"
                        : answer === j
                          ? " incorrect"
                          : "")
                  }
                  disabled={answer !== undefined || waiting || missing}
                  onClick={() =>
                    start({ ...attempt, answers: [...attempt.answers, j] })
                  }
                >
                  {current.options[j]}
                </button>
              ))}
              {answer !== undefined && (
                <section aria-live="polite">
                  <b>
                    {answer === current.answer
                      ? "Correct"
                      : "Answer · " + current.options[current.answer]}
                  </b>
                  <p>{current.explanation}</p>
                  <View
                    lesson={lesson}
                    pages={current.pages.map((n) => lesson.sequence[n - 1])}
                  >
                    View supporting slides
                  </View>
                  <button
                    className="button primary full-width"
                    onClick={() => {
                      if (index + 1 < attempt.set.length) {
                        update({});
                        next(index + 1);
                      } else {
                        change((p) =>
                          recordAttempt(
                            p,
                            attempt.key,
                            score,
                            attempt.set.length,
                          ),
                        );
                        start({ ...attempt, done: true });
                      }
                    }}
                  >
                    {index + 1 === attempt.set.length
                      ? "Save result"
                      : "Next question"}
                  </button>
                </section>
              )}
            </>
          )
        )}
      </div>
    </StudyDialog>
  );
}
export function QuizButton({ id }: { id?: string }) {
  const session = useContext(SessionContext);
  if (!id || !Object.hasOwn(library, id)) return null;
  return (
    <button
      type="button"
      className="study-link"
      onClick={(e) => {
        e.stopPropagation();
        session?.quiz?.(id);
      }}
    >
      Lesson Quiz
    </button>
  );
}
function QuizLoader({ close }: { close: () => void }) {
  const book = useContext(BookContext);
  return book ? (
    <Questions lesson={book} close={close} />
  ) : (
    <button className="study-link" onClick={close}>
      Loading quiz · Cancel
    </button>
  );
}
export function JournalLesson({ id }: { id: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!hasLesson(id)) return null;
  return (
    <>
      <QuizButton id={id} />
      <details
        className="curriculum-source-details"
        onToggle={(e) => setExpanded(e.currentTarget.open)}
      >
        <summary>Lesson materials</summary>
        {expanded && (
          <LessonProvider id={id}>
            <HubContents hideQuiz />
          </LessonProvider>
        )}
      </details>
    </>
  );
}
export function LessonHub({
  id,
  select,
}: {
  id?: string;
  select?: (id: string) => void;
}) {
  if (!id || !Object.hasOwn(library, id)) return null;
  return (
    <SelectedCard.Provider value={select}>
      <LessonProvider id={id}>
        <HubContents />
      </LessonProvider>
    </SelectedCard.Provider>
  );
}
function Supplement({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  if (!Object.hasOwn(supplements, id)) return null;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{label}</summary>
      {open && (
        <LessonProvider id={id}>
          <HubContents />
        </LessonProvider>
      )}
    </details>
  );
}
function HubContents({ hideQuiz = false }: { hideQuiz?: boolean }) {
  const book = useContext(BookContext);
  if (!book) return null;
  return (
    <div className="lesson-hub">
      {!hideQuiz && <QuizButton id={book.id} />}
      <View lesson={book} pages={book.sequence}>
        Full lesson
      </View>
      <OtherVersions book={book} />
      {book.works.length > 0 && (
        <details>
          <summary>Readings and citations · {book.works.length}</summary>
          {book.works.map((work) => (
            <SourceWork key={work.id} work={work} lesson={book} />
          ))}
        </details>
      )}
      {book.id.startsWith("human-language-section-") &&
        Object.hasOwn(library, book.id) && (
          <>
            <Supplement
              id="human-language-section-01"
              label="Course introduction and reading list"
            />
            <Supplement
              id="human-language-section-14"
              label="Complete lecture bibliography"
            />
          </>
        )}
    </div>
  );
}
