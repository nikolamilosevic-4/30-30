import {
  useContext,
  useMemo,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
} from "react";
import { ArrowLeft, ArrowUpRight, Library, MapPin, Search } from "lucide-react";
import { Modal, pdfPageReference, ProgressBar } from "./components";
import { academicTopicNumber, readableError, type Curriculum } from "./domain";
import { ResearchFilesContext, downloadPDF } from "./research-files";
import { FindPublication } from "./publication-menu";
import { openPublication } from "./publication-links";
import { LessonHub, ReadingAccess } from "./lesson-library";
import {
  archiveEntries,
  canMark,
  matches,
  personalNotes,
  setPaperReview,
  updateNotes,
  type Entry,
  type JournalField,
} from "./archive-model";
import {
  canonicalId,
  doiLink,
  researchItems,
  researchMetrics,
  reviewRecord,
  safeArticleUrl,
  type ResearchState,
} from "./research";
export type ResearchChange = (
  change: (state: ResearchState) => ResearchState,
) => void;
export interface ArchiveScope {
  worldId?: string;
  lectureId?: string;
  itemId?: string;
}
export function ResearchProgress({
  state,
  worldId,
  lectureId,
  subjectIds,
}: {
  state: ResearchState;
  worldId?: string;
  lectureId?: string;
  subjectIds?: string[];
}) {
  const m = useMemo(() => {
    if (worldId || !subjectIds)
      return researchMetrics(state, worldId, lectureId);
    const all = subjectIds.map((id) => researchMetrics(state, id, lectureId));
    const total = all.reduce((n, m) => n + m.total, 0),
      done = all.reduce((n, m) => n + m.done, 0);
    return {
      total,
      done,
      percent: total ? (done / total) * 100 : 0,
      paper: all.reduce((n, m) => n + m.paper, 0),
      context: all.reduce((n, m) => n + m.context, 0),
    };
  }, [state, worldId, lectureId, subjectIds]);
  return (
    <div className="research-progress" aria-label="Research progress">
      <div>
        <span>Research Progress</span>
        <strong>
          {m.total ? `${m.percent.toFixed(1)}%` : "Awaiting references"}
        </strong>
      </div>
      <ProgressBar
        label="Research progress"
        value={m.total ? m.percent : null}
      />
      <small>
        {m.done}/{m.total} review cards · {m.paper} paper · {m.context} lecture
        context
      </small>
    </div>
  );
}
export function RelatedResearch({
  state,
  levelId,
  onOpen,
  papers,
}: {
  state: ResearchState;
  levelId: string;
  onOpen: (id: string) => void;
  papers?: { id: string; filename?: string }[];
}) {
  const items = useMemo(() => {
    const all = researchItems(state);
    if (!papers) return all.filter((i) => i.linkedLevelIds.includes(levelId));
    const ids = [...new Set(papers.map((p) => canonicalId(state, p.id)))];
    return ids.flatMap((id) => all.filter((item) => item.id === id));
  }, [state, levelId, papers]);
  if (!items.length) return null;
  return (
    <section className="related-research">
      <h3>
        <Library size={18} /> {papers ? "Research papers" : "Related Research"}{" "}
        <small>{items.length}</small>
      </h3>
      {items.map((item) => (
        <button
          key={item.id}
          className="related-card"
          onClick={() => onOpen(item.id)}
          data-review-id={item.id}
        >
          <strong>
            {reviewRecord(state, item.id).citation || item.displayCitation}
          </strong>
          <small>
            {papers
              ? papers.find((p) => canonicalId(state, p.id) === item.id)
                  ?.filename
              : state.catalog.references
                  .filter((r) => item.referenceIds.includes(r.id))
                  .flatMap((r) =>
                    r.slideMappings
                      .filter((m) => m.levelIds.includes(levelId))
                      .map(
                        (m) =>
                          `${r.source.filename} · ${
                            m.pdfPages
                              ? pdfPageReference(m.pdfPages)
                              : `slide ${m.slideLabel ?? m.slide}${m.mergedPdfPage ? ` · merged PDF p. ${m.mergedPdfPage}` : ""}`
                          }`,
                      ),
                  )
                  .join(" · ")}
          </small>
        </button>
      ))}
    </section>
  );
}
const introduction =
  "Find required exam readings, optional papers for further study, and research cited in your professors’ lecture slides across all your courses.";
type Saved = {
  saveStatus?: "saving" | "saved" | "error";
  savedRecords?: ResearchState["records"];
};
type Props = Saved & {
  state: ResearchState;
  curriculum: Curriculum;
  scope: ArchiveScope;
  subjectIds?: string[];
  onChange: ResearchChange;
  onNavigate: (worldId: string, id: string) => void;
  onClose: () => void;
};

function Associations({
  entry,
  detail = false,
}: {
  entry: Entry;
  detail?: boolean;
}) {
  return (
    <>
      {entry.courses.map((course) => {
        const ranges = course.lessons.map((l) => l.range);
        return (
          <span className="archive-course" key={course.id}>
            {course.title}
            {!!course.lessons.length && (
              <small>
                {!detail && ranges.every(Boolean)
                  ? (ranges.length > 1 || ranges[0].includes("–")
                      ? "Lectures "
                      : "Lecture ") + ranges.join(" · ")
                  : course.lessons
                      .map((l) =>
                        l.range && !/^Lectures?\s/i.test(l.title)
                          ? l.range + " · " + l.title
                          : l.title,
                      )
                      .join(" / ")}
              </small>
            )}
          </span>
        );
      })}
    </>
  );
}
function citation(entry: Entry, state: ResearchState) {
  return (
    entry.ids.map((id) => state.records[id]?.citation).find(Boolean) ||
    entry.cards[0]?.displayCitation ||
    entry.works[0]?.title
  );
}
export function ResearchArchive(props: Props) {
  const { state, curriculum, scope, subjectIds, onNavigate, onClose } = props;
  const [subject, setSubject] = useState(scope.worldId ?? ""),
    [lecture, setLecture] = useState(scope.lectureId ?? ""),
    [query, setQuery] = useState(""),
    [selected, select] = useState(scope.itemId ?? "");
  const entries = useMemo(
    () => archiveEntries(state, curriculum, subjectIds),
    [state.catalog, state.aliases, state.splits, curriculum, subjectIds],
  );
  const active = entries.find(
    (e) => e.key === selected || e.ids.includes(canonicalId(state, selected)),
  );
  const lectures = useMemo(() => {
    const list = new Map<string, string>();
    for (const e of entries)
      for (const c of e.courses)
        if (!subject || c.id === subject)
          for (const l of c.lessons) list.set(l.id, l.title);
    const order = curriculum.worlds.flatMap(
      (w) => w.lectureBlocks?.map((l) => l.id) ?? [],
    );
    return Array.from(list).sort(
      (a, b) => order.indexOf(a[0]) - order.indexOf(b[0]),
    );
  }, [entries, subject, curriculum]);
  const location = state.catalog.lectureBlocks.find(
    (l) => l.lectureBlockId === lecture,
  );
  const results = useMemo(
    () => entries.filter((e) => matches(e, state, subject, lecture, query)),
    [entries, subject, lecture, query, state],
  );
  const focus = useRef<HTMLButtonElement>(null);
  return (
    <Modal title="Research Archive" onClose={onClose} wide>
      <div className={"research-archive" + (active ? " has-card" : "")}>
        <aside className="archive-browser">
          <p className="archive-mobile-intro">{introduction}</p>
          <label className="archive-search">
            <Search size={16} />
            <input
              aria-label="Search research"
              placeholder="Title, author, year, lecture, notes…"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="archive-filters">
            <label>
              Course
              <select
                aria-label="Research course"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setLecture("");
                  select("");
                }}
              >
                <option value="">All courses</option>
                {curriculum.worlds
                  .filter((w) => !subjectIds || subjectIds.includes(w.id))
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Lecture
              <select
                aria-label="Research lecture"
                value={lecture}
                onChange={(e) => {
                  setLecture(e.target.value);
                  select("");
                }}
              >
                <option value="">All lectures</option>
                {lectures.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {lecture && (
            <div className="archive-intro">
              <h3>
                {location?.title ??
                  lectures.find(([id]) => id === lecture)?.[1]}
              </h3>
              <LessonHub key={lecture} id={lecture} select={select} />
              {location?.outpostId && (
                <button
                  className="button"
                  onClick={() =>
                    onNavigate(location.worldId, location.outpostId!)
                  }
                >
                  <MapPin size={15} /> Visit Research and Quiz Hub
                </button>
              )}
            </div>
          )}
          <div className="archive-results">
            {results.map((e) => (
              <button
                key={e.key}
                data-review-id={e.id}
                aria-pressed={active === e}
                className={"archive-result" + (active === e ? " selected" : "")}
                onClick={(event) => {
                  focus.current = event.currentTarget;
                  select(e.key);
                }}
              >
                <strong>{citation(e, state)}</strong>
                <Associations entry={e} />
              </button>
            ))}
            {!results.length && (
              <p className="muted">No references match these filters.</p>
            )}
          </div>
        </aside>
        {active ? (
          <ResearchCard
            key={active.key}
            {...props}
            entry={active}
            back={() => {
              select("");
              requestAnimationFrame(() =>
                focus.current?.focus({ preventScroll: true }),
              );
            }}
          />
        ) : (
          <div className="archive-empty">
            <h3>Research Archive</h3>
            <p>{introduction}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

const journalFields = [
  ["researchQuestion", "Research question", "What did the authors want to find out?"],
  ["method", "Methodology", "Who or what did they study, and what did they measure or compare?"],
  ["keyFinding", "Results", "What was the main finding? Include a key number or difference if it helps."],
  ["personalNotes", "Notes", "What do you think the finding means? What questions do you still have?"],
] as const;

function Notes({
  state,
  entry,
  onChange,
  saveStatus,
  savedRecords,
}: Props & { entry: Entry }) {
  const [draft, setDraft] = useState<{ field: JournalField; text: string } | null>(null);
  const journal = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const section = journal.current!;
    const size = () => {
      for (const box of section.querySelectorAll("textarea")) {
        box.style.height = "auto";
        box.style.height = (box.scrollHeight + 2) + "px";
      }
    };
    size();
    let width = section.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width !== section.clientWidth) {
        width = section.clientWidth;
        size();
      }
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [draft, state.records]);
  const pending = useRef<null | (() => void)>(null);
  function flush() {
    const write = pending.current;
    pending.current = null;
    write?.();
  }
  // Keep typing local. Flush synchronously on blur, card switch or dismissal,
  // including when a touch or keyboard action removes the focused textarea.
  useLayoutEffect(() => () => flush(), []);
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(flush, 400);
    const hide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        flush();
        e.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", hide, true);
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide, true);
      window.removeEventListener("beforeunload", warn);
    };
  }, [draft]);
  const saved =
    !!savedRecords &&
    entry.ids.every((id) =>
      journalFields.every(([key]) =>
        (savedRecords[id]?.notes[key] ?? "") === (state.records[id]?.notes[key] ?? ""),
      ),
    );
  const [edited, edit] = useState(false);
  const hasNotes = journalFields.some(([key]) => personalNotes(state, entry, key));
  return (
    <section className="research-journal" ref={journal}>
      {journalFields.map(([field, label, placeholder], i) => (
        <label key={field}>
          <span className="research-section-title">
            {label}
            {i === 0 && (
              <small role="status">
                {saveStatus === "error"
                  ? "Not saved"
                  : draft !== null || saveStatus === "saving" || !saved
                    ? "Saving…"
                    : hasNotes || edited ? "Saved" : ""}
              </small>
            )}
          </span>
          <textarea
            rows={2}
            aria-label={label}
            placeholder={placeholder}
            value={draft?.field === field ? draft.text : personalNotes(state, entry, field)}
            onBlur={flush}
            onChange={(event) => {
              const text = event.target.value;
              if (draft && draft.field !== field) flush();
              setDraft({ field, text });
              edit(true);
              pending.current = () => {
                onChange((s) => updateNotes(s, entry, text, field));
                setDraft(null);
              };
            }}
          />
        </label>
      ))}
    </section>
  );
}

function ResearchCard(props: Props & { entry: Entry; back: () => void }) {
  const { entry: e, state, curriculum, back, onNavigate, onChange } = props;
  const files = useContext(ResearchFilesContext),
    [error, fail] = useState("");
  const article = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (window.matchMedia("(max-width:700px)").matches)
      article.current?.focus({ preventScroll: true });
  }, []);
  const records = e.ids.map((id) => reviewRecord(state, id));
  const r = records[0],
    item = e.cards[0],
    work = e.works[0];
  const refs = state.catalog.references.filter((ref) =>
    e.cards.some((c) => c.referenceIds.includes(ref.id)),
  );
  const title = r.paperTitle || work?.title || item?.titleAsIndexed;
  const reference = citation(e, state);
  const authors = r.authors || work?.authors || item?.authorsAsIndexed;
  const year = r.year || work?.year || item?.yearAsIndexed;
  const links = new Map<string, string>();
  for (const w of e.works) {
    const url = safeArticleUrl(w.authority ?? "");
    if (url)
      links.set(
        url,
        url.startsWith("https://pubmed.ncbi.nlm.nih.gov/")
          ? "PubMed"
          : "Publication record",
      );
    const doi = doiLink(w.doi ?? "");
    if (doi) links.set(doi, "Open DOI");
  }
  for (const rec of records) {
    const url = safeArticleUrl(rec.articleUrl);
    if (url) links.set(url, "Saved article");
  }
  const readings = e.works.filter(
    (w, i, all) =>
      w.reading && all.findIndex((x) => x.reading === w.reading) === i,
  );
  const attachments = [...new Set(records.flatMap((rec) => rec.attachmentIds))];
  const checked = records.some((rec) => rec.state === "reviewed_paper");
  const eligible = e.ids.some((id) => canMark(state, e, id));
  const tags = new Set<string>();
  for (const w of e.works) {
    if (w.status === "required") tags.add("Required reading");
    if (w.status === "optional") tags.add("Optional reading");
    if (w.cited) tags.add("Cited in slides");
  }
  if (!tags.size && refs.some((ref) => ref.slideMappings.length))
    tags.add("Cited in slides");
  if (!tags.size && item?.sourceCategory) tags.add(item.sourceCategory);
  const topics = new Set([
    ...e.cards.flatMap((c) => [
      ...c.linkedLevelIds,
      ...(c.resourceLevelIds ?? []),
    ]),
    ...e.works.flatMap((w) => w.topics),
  ]);
  return (
    <article
      className="research-card"
      data-review-id={e.id}
      ref={article}
      tabIndex={-1}
    >
      <button className="text-button archive-back" onClick={back}>
        <ArrowLeft size={16} /> Back to collection
      </button>
      <h3 className="citation-title">{title || reference}</h3>
      {title && reference !== title && (
        <p className="original-citation">{reference}</p>
      )}
      {authors && (
        <p className="publication-byline">
          {authors}
          {year && !authors.includes(year) ? " · " + year : ""}
        </p>
      )}
      {item?.publicationAsSupplied && (
        <p className="publication-byline">{item.publicationAsSupplied}</p>
      )}
      <Associations entry={e} detail />
      <div className="research-tags">
        {[...tags].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="research-links">
        {readings.map((w, i) => (
          <ReadingAccess
            key={w.lesson + w.id}
            work={w}
            label={
              readings.length > 1 ? "Open reading " + (i + 1) : "Open reading"
            }
          />
        ))}
        {attachments.map((id, i) => (
          <button
            key={id}
            className="button"
            onClick={() =>
              void downloadPDF(id, files).catch((err) =>
                fail(readableError(err)),
              )
            }
          >
            Download PDF{attachments.length > 1 ? " " + (i + 1) : ""}
          </button>
        ))}
        {[...links].map(([url, label]) => (
          <button
            className="text-button saved-article"
            type="button"
            key={url}
            onClick={(event) => openPublication(url, event.nativeEvent)}
          >
            {label} <ArrowUpRight size={14} />
          </button>
        ))}
        <FindPublication
          item={{
            ...item,
            displayCitation: reference,
            titleAsIndexed: title,
            authorsAsIndexed: authors,
            yearAsIndexed: year,
          }}
          record={r}
          references={refs}
        />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {eligible && (
        <label className="paper-confirmation">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => {
              const value = event.target.checked;
              onChange((s) => setPaperReview(s, e, value));
            }}
          />
          I accessed and reviewed the paper.
        </label>
      )}
      <Notes {...props} />
      {!!(refs.length || topics.size) && (
        <details className="research-details">
          <summary>Lecture sources and topics</summary>
          {e.courses.map((course) => {
            const world = curriculum.worlds.find((w) => w.id === course.id)!;
            return (
              <section key={course.id} className="source-record">
                <strong>{course.title}</strong>
                {course.lessons.map((l) => {
                  const block = state.catalog.lectureBlocks.find(
                    (b) => b.lectureBlockId === l.id,
                  );
                  const pages = refs
                    .filter((ref) => ref.source.lectureBlockId === l.id)
                    .flatMap(
                      (ref) =>
                        ref.source.pdfPages?.map(pdfPageReference) ??
                        (ref.source.slideLabels ?? ref.source.slides).map(
                          (n) => "Slide " + n,
                        ),
                    );
                  return (
                    <div key={l.id}>
                      <p>{l.title}</p>
                      {!!pages.length && (
                        <small>{[...new Set(pages)].join(" · ")}</small>
                      )}
                      {block?.outpostId && (
                        <button
                          className="text-button"
                          onClick={() =>
                            onNavigate(course.id, block.outpostId!)
                          }
                        >
                          <MapPin size={14} /> Show Research and Quiz Hub in 3D
                        </button>
                      )}
                    </div>
                  );
                })}
                {world.levels
                  .filter((l) => topics.has(l.id))
                  .map((l) => (
                    <button
                      key={l.id}
                      className="related-card"
                      onClick={() => onNavigate(course.id, l.id)}
                    >
                      <MapPin size={15} />
                      Topic {academicTopicNumber(world, l)} · {l.title}
                    </button>
                  ))}
              </section>
            );
          })}
        </details>
      )}
    </article>
  );
}
