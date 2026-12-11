import { useContext, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Library, MapPin, Search } from "lucide-react";
import { Modal, ProgressBar } from "./components";
import type { Curriculum } from "./domain";
import { readableError } from "./domain";
import { ResearchFilesContext, attachPDF, downloadPDF } from "./research-files";
import { FindPublication } from "./publication-menu";
import { openPublication } from "./publication-links";
import {
  canonicalId,
  canReviewPaper,
  doiLink,
  mergeResearch,
  noteFields,
  researchItems,
  researchMetrics,
  reviewed,
  reviewRecord,
  reviewStates,
  safeArticleUrl,
  splitReference,
  stateLabels,
  unlinkResearch,
  updateResearch,
  type ResearchItem,
  type ResearchRecord,
  type ResearchState,
  type ReviewState,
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
}: {
  state: ResearchState;
  levelId: string;
  onOpen: (id: string) => void;
}) {
  const items = useMemo(
    () =>
      researchItems(state).filter((i) => i.linkedLevelIds.includes(levelId)),
    [state, levelId],
  );
  if (!items.length) return null;
  return (
    <section className="related-research">
      <h3>
        <Library size={18} /> Related Research <small>{items.length}</small>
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
          <span
            className={`review-status ${reviewRecord(state, item.id).state}`}
          >
            {stateLabels[reviewRecord(state, item.id).state]}
          </span>
          <small>
            {state.catalog.references
              .filter((r) => item.referenceIds.includes(r.id))
              .flatMap((r) =>
                r.slideMappings
                  .filter((m) => m.levelIds.includes(levelId))
                  .map((m) => `${r.source.filename} · slide ${m.slide}`),
              )
              .join(" · ")}
          </small>
        </button>
      ))}
    </section>
  );
}
export function ResearchArchive({
  state,
  curriculum,
  scope,
  subjectIds,
  onChange,
  onNavigate,
  onClose,
}: {
  state: ResearchState;
  curriculum: Curriculum;
  scope: ArchiveScope;
  subjectIds?: string[];
  onChange: ResearchChange;
  onNavigate: (worldId: string, id: string) => void;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState(scope.worldId ?? ""),
    [lecture, setLecture] = useState(scope.lectureId ?? ""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [selected, setSelected] = useState(scope.itemId ?? ""),
    [collection, setCollection] = useState("all");
  const items = useMemo(
    () =>
      researchItems(state).filter(
        (i) => !subjectIds || subjectIds.includes(i.worldId),
      ),
    [state, subjectIds],
  );
  const active = items.find((i) => i.id === canonicalId(state, selected));
  const lectures = state.catalog.lectureBlocks.filter(
    (l) =>
      (!subjectIds || subjectIds.includes(l.worldId)) &&
      (!subject || l.worldId === subject) &&
      l.outpostId,
  );
  const results = items
    .filter((i) => {
      const r = reviewRecord(state, i.id),
        refs = state.catalog.references.filter((x) =>
          i.referenceIds.includes(x.id),
        );
      const text = [
        i.displayCitation,
        i.titleAsIndexed,
        i.documentType,
        i.researchFocusAsIndexed,
        r.citation,
        r.authors,
        r.year,
        r.paperTitle,
        r.articleUrl,
        ...Object.values(r.notes),
        ...refs.map((x) => x.rawCitation),
        ...refs.map((x) => x.source.filename),
        ...i.lectureBlockIds.map(
          (id) =>
            state.catalog.lectureBlocks.find((l) => l.lectureBlockId === id)
              ?.title,
        ),
      ]
        .join(" ")
        .toLocaleLowerCase();
      return (
        (!subject || i.worldId === subject) &&
        (!lecture || i.lectureBlockIds.includes(lecture)) &&
        (status === "all" || r.state === status) &&
        (!query || text.includes(query.toLocaleLowerCase())) &&
        (collection !== "unfinished" || !reviewed(r.state)) &&
        (collection !== "recent" || reviewed(r.state)) &&
        (collection !== "notes" || Object.values(r.notes).some(Boolean)) &&
        (collection !== "links" || !!r.articleUrl || !!r.attachmentIds.length)
      );
    })
    .sort((a, b) =>
      collection === "recent"
        ? reviewRecord(state, b.id).reviewedAt.localeCompare(
            reviewRecord(state, a.id).reviewedAt,
          )
        : 0,
    );
  const location = state.catalog.lectureBlocks.find(
    (l) => l.lectureBlockId === lecture,
  );
  return (
    <Modal
      title="Research Archive"

      onClose={onClose}
      wide
    >
      <div className={`research-archive ${active ? "has-card" : ""}`}>
        <aside className="archive-browser">
          <div className="archive-intro">
            {location && <h3>{location.title}</h3>}
            <ResearchProgress
              state={state}
              subjectIds={subjectIds}
              worldId={subject || undefined}
              lectureId={lecture || undefined}
            />
            {location?.outpostId && (
              <button
                className="button"
                onClick={() =>
                  onNavigate(location.worldId, location.outpostId!)
                }
              >
                <MapPin size={15} /> Visit this research outpost
              </button>
            )}
          </div>
          <label className="archive-search">
            <Search size={16} />
            <input
              aria-label="Search research"
              placeholder="Author, year, citation, lecture, notes…"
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
                onChange={(e) => setLecture(e.target.value)}
              >
                <option value="">All lectures</option>
                {lectures.map((l) => (
                  <option key={l.lectureBlockId} value={l.lectureBlockId}>
                    {l.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Review status
              <select
                aria-label="Research status filter"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="all">All states</option>
                {reviewStates.map((s) => (
                  <option key={s} value={s}>
                    {stateLabels[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Collection
              <select
                aria-label="Research collection"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
              >
                <option value="all">All research</option>
                <option value="recent">Recently reviewed</option>
                <option value="unfinished">Unfinished research</option>
                <option value="notes">With journal notes</option>
                <option value="links">Saved articles & PDFs</option>
              </select>
            </label>
          </div>
          <div className="archive-result-count" role="status">
            {results.length} review cards
          </div>
          <div className="archive-results">
            {results.map((i) => (
              <button
                key={i.id}
                data-review-id={i.id}
                className={`archive-result ${active?.id === i.id ? "selected" : ""}`}
                onClick={() => setSelected(i.id)}
              >
                <span
                  className={`review-status ${reviewRecord(state, i.id).state}`}
                >
                  {stateLabels[reviewRecord(state, i.id).state]}
                </span>
                <strong>
                  {reviewRecord(state, i.id).citation || i.displayCitation}
                </strong>
                <small>
                  {i.lectureBlockIds
                    .map(
                      (id) =>
                        state.catalog.lectureBlocks.find(
                          (l) => l.lectureBlockId === id,
                        )?.title,
                    )
                    .join(" · ")}
                </small>
              </button>
            ))}
            {!results.length && (
              <p className="muted">No references match these filters.</p>
            )}
          </div>
        </aside>
        {active ? (
          <ResearchCard
            key={active.id}
            item={active}
            state={state}
            curriculum={curriculum}
            onChange={onChange}
            onNavigate={onNavigate}
            onBack={() => setSelected("")}
          />
        ) : (
          <div className="archive-empty">
            <h3>Research Archive</h3>
            <p>
              Browse, review and track research papers and citations across your
              courses.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
function ResearchCard({
  item,
  state,
  curriculum,
  onChange,
  onNavigate,
  onBack,
}: {
  item: ResearchItem;
  state: ResearchState;
  curriculum: Curriculum;
  onChange: ResearchChange;
  onNavigate: (w: string, id: string) => void;
  onBack: () => void;
}) {
  const files = useContext(ResearchFilesContext);
  const r = reviewRecord(state, item.id),
    world = curriculum.worlds.find((w) => w.id === item.worldId)!;
  const refs = state.catalog.references.filter((ref) =>
    item.referenceIds.includes(ref.id),
  );
  const [error, setError] = useState(""),
    [mergeTarget, setMergeTarget] = useState(""),
    [evidence, setEvidence] = useState(""),
    [busy, setBusy] = useState(false);
  const change = (patch: Partial<ResearchRecord>) => {
    try {
      updateResearch(state, item.id, patch);
      onChange((s) => updateResearch(s, item.id, patch));
      setError("");
    } catch (e) {
      setError(readableError(e));
    }
  };
  const url = safeArticleUrl(r.articleUrl),
    doi = doiLink(r.doi);
  return (
    <article className="research-card" data-review-id={item.id}>
      <button className="text-button archive-back" onClick={onBack}>
        <ArrowLeft size={16} /> Back to collection
      </button>
      <span className="eyebrow">RESEARCH JOURNAL · {world.title}</span>
      <h3 className="citation-title">{r.citation || item.displayCitation}</h3>
      {(r.paperTitle || item.titleAsIndexed) && (
        <h4 className="publication-title">
          {r.paperTitle || item.titleAsIndexed}
        </h4>
      )}
      {item.titleAsIndexed && (
        <p className="publication-byline">
          Authors & year as cited:{" "}
          {r.authors ||
            item.displayCitation.replace(/\s*\(\d{4}[a-z]?\).*$/, "")}{" "}
          ·{" "}
          {r.year ||
            item.displayCitation.match(/\((\d{4}[a-z]?)\)/)?.[1] ||
            "Year not specified"}
        </p>
      )}
      {r.citation && (
        <p className="original-citation">
          Indexed citation: {item.displayCitation}
        </p>
      )}
      <div className="research-tags">
        <span>
          {(
            r.referenceType ||
            item.documentType ||
            item.entryTypes.join(" · ")
          ).replaceAll("_", " ")}
        </span>
        <span>{r.verification.replaceAll("_", " ")}</span>
        <span>
          {item.referenceIds.length} source{" "}
          {item.referenceIds.length === 1 ? "entry" : "entries"}
        </span>
      </div>
      <div className="research-links">
        <FindPublication item={item} record={r} references={refs} />
        {url && (
          <button
            type="button"
            className="text-button saved-article"
            onClick={(e) => openPublication(url, e.nativeEvent)}
            title="Open in a new tab"
          >
            Saved article <ArrowUpRight size={14} />
          </button>
        )}
      </div>
      {item.researchFocusAsIndexed && (
        <section
          className="indexed-finding"
          aria-label="Supplied publication metadata"
        >
          <h4>Research focus / finding · supplied index</h4>
          <p>{item.researchFocusAsIndexed}</p>
          <small>
            Source-supplied information, not independently verified. Your
            personal journal is below.
          </small>
          {item.doiAsPrinted && (
            <p className="doi-as-printed">
              DOI as printed: {item.doiAsPrinted} · source supplied, unverified
            </p>
          )}
          {item.qualifiedIdentification && (
            <p className="attribution-uncertainty">
              Qualified identification · the index does not establish a
              definitive source.
            </p>
          )}
          {item.attributionNote && (
            <p className="attribution-uncertainty">{item.attributionNote}</p>
          )}
          <dl className="attribution-legend">
            {[
              ...new Set(
                refs.map((ref) => ref.source.attributionStatus).filter(Boolean),
              ),
            ].map((code) => (
              <div key={code}>
                <dt>{code}</dt>
                <dd>{state.catalog.attributionStatusLegend?.[code!]}</dd>
              </div>
            ))}
          </dl>
          <small>
            Attribution classifications describe the source relationship, not
            bibliographic verification.
          </small>
        </section>
      )}
      <section className="review-controls">
        <label>
          Review state
          <select
            aria-label="Review state"
            value={r.state}
            onChange={(e) => change({ state: e.target.value as ReviewState })}
          >
            {reviewStates.map((s) => (
              <option
                key={s}
                value={s}
                disabled={s === "reviewed_paper" && !canReviewPaper(item, r)}
              >
                {stateLabels[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="paper-confirmation">
          <input
            type="checkbox"
            checked={r.paperAccessConfirmed}
            onChange={(e) =>
              change({
                paperAccessConfirmed: e.target.checked,
                ...(!e.target.checked && r.state === "reviewed_paper"
                  ? { state: "in_progress" as const }
                  : {}),
              })
            }
          />{" "}
          I accessed and reviewed the paper itself.
        </label>
        <p>
          “Paper reviewed” records reading the paper. “Lecture context reviewed”
          records reviewing its use in the slides. Both count toward research
          progress. For incomplete or unpublished references, add an identified
          source before selecting paper review.
        </p>
        <span className={`review-status ${r.state}`} role="status">
          {stateLabels[r.state]} ·{" "}
          {reviewed(r.state)
            ? "Counts toward research progress"
            : "Not yet counted"}
        </span>
      </section>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className="research-journal">
        <div className="research-section-title">
          <h4>Field notes</h4>
          <small>Autosave enabled</small>
        </div>
        {Object.entries(noteFields).map(([key, label]) => (
          <label key={key}>
            {label}
            <textarea
              aria-label={label}
              rows={key === "personalNotes" ? 4 : 3}
              value={r.notes[key as keyof typeof noteFields]}
              onChange={(e) =>
                change({ notes: { ...r.notes, [key]: e.target.value } })
              }
              placeholder="Your observations…"
            />
          </label>
        ))}
      </section>
      {item.sourceRecordId && (
        <details className="research-details original-bibliography">
          <summary>Original consolidated bibliography record</summary>
          {state.catalog.sourceRecords
            ?.filter((s) => refs.some((ref) => ref.sourceRecordId === s.id))
            .map((s) => (
              <pre key={s.id} data-bibliography-id={s.id}>
                {s.rawBibliographyRecord}
              </pre>
            ))}
        </details>
      )}
      <details className="research-details" open>
        <summary>
          Lecture sources & slide occurrences{" "}
          <span>{refs.reduce((n, x) => n + x.slideMappings.length, 0)}</span>
        </summary>
        {refs.map((ref) => (
          <section
            className="source-record"
            key={ref.id}
            data-source-id={ref.id}
          >
            <small>
              ORIGINAL INDEX ENTRY {ref.indexEntryNumber} · PAGE{" "}
              {ref.source.indexPdfPage}
            </small>
            <blockquote>{ref.rawCitation}</blockquote>
            <strong>
              {
                state.catalog.lectureBlocks.find(
                  (l) => l.lectureBlockId === ref.source.lectureBlockId,
                )?.title
              }
            </strong>
            <p className="source-filename">{ref.source.filename}</p>
            <p>
              Slides {ref.source.slides.join(", ")} ·{" "}
              {ref.entryType.replaceAll("_", " ")} ·{" "}
              {ref.bibliographicVerification.replaceAll("_", " ")}
            </p>
            {ref.source.annotation && <p>{ref.source.annotation}</p>}
            <button
              className="text-button"
              onClick={() =>
                onNavigate(
                  item.worldId,
                  `${ref.source.lectureBlockId}-research-outpost`,
                )
              }
            >
              <MapPin size={14} /> Show research outpost in 3D
            </button>
            <details>
              <summary>Slide-to-topic mappings</summary>
              {ref.slideMappings.map((m, i) => (
                <div className="slide-mapping" key={i} data-slide={m.slide}>
                  <b>Slide {m.slide}</b>
                  {m.levelIds.map((id) => {
                    const level = world.levels.find((l) => l.id === id);
                    return (
                      <button
                        key={id}
                        className="text-button"
                        disabled={!level}
                        onClick={() => onNavigate(item.worldId, id)}
                      >
                        Topic {level?.order} · {level?.title ?? id}
                      </button>
                    );
                  })}
                  {m.note && <p>{m.note}</p>}
                  <small>
                    Candidate subtopic context links, not proven claim-level
                    citations:
                  </small>
                  {m.candidateTaskIds.map((id) => (
                    <p key={id}>
                      {world.levels
                        .flatMap((l) => l.tasks)
                        .find((t) => t.id === id)?.title ?? id}
                    </p>
                  ))}
                </div>
              ))}
            </details>
          </section>
        ))}
      </details>
      <section className="research-destinations">
        <h4>Linked topics</h4>
        {item.linkedLevelIds.map((id) => {
          const level = world.levels.find((l) => l.id === id);
          return (
            <button
              key={id}
              className="related-card"
              disabled={!level}
              onClick={() => onNavigate(item.worldId, id)}
            >
              <MapPin size={15} />
              <span>
                {level?.order}. {level?.title ?? id}
              </span>
            </button>
          );
        })}
      </section>
      <details className="research-details">
        <summary>Correct metadata & attach a source</summary>
        <p className="muted">
          Your corrections are stored alongside the untouched original
          citations. Only enter bibliographic information you have identified.
        </p>
        <div className="metadata-fields">
          {(
            [
              ["citation", "Corrected citation"],
              ["authors", "Authors"],
              ["year", "Year"],
              ["paperTitle", "Paper title"],
              ["referenceType", "Reference type"],
              ["doi", "Identified DOI"],
              ["articleUrl", "Article link"],
              ["verificationNote", "Verification evidence"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                aria-label={label}
                value={r[key]}
                onChange={(e) => change({ [key]: e.target.value })}
              />
            </label>
          ))}
          <label>
            Bibliographic verification
            <select
              aria-label="Bibliographic verification"
              value={r.verification}
              onChange={(e) =>
                change({
                  verification: e.target
                    .value as ResearchRecord["verification"],
                })
              }
            >
              <option value="not_independently_verified">
                Not independently verified
              </option>
              <option value="verified_by_user">Verified by me</option>
              <option value="needs_correction">Needs correction</option>
            </select>
          </label>
        </div>
        {r.articleUrl && !url && (
          <p className="error">
            Use a complete http:// or https:// article URL.
          </p>
        )}
        {r.doi && !doi && (
          <p className="error">
            Enter a DOI beginning with 10. or a doi.org link.
          </p>
        )}
        <label className="button file-button">
          {busy ? "Saving PDF…" : "Attach your PDF"}
          <input
            type="file"
            aria-label="Attach research PDF"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              try {
                const id = await attachPDF(file, files);
                onChange((s) =>
                  updateResearch(s, item.id, {
                    attachmentIds: [
                      ...reviewRecord(s, item.id).attachmentIds,
                      id,
                    ],
                  }),
                );
                setError("");
              } catch (err) {
                setError(readableError(err));
              } finally {
                setBusy(false);
                e.target.value = "";
              }
            }}
          />
        </label>
        <p className="muted">
          PDFs stay on this device and are included in full backups. Maximum 25
          MB per file.
        </p>
        {r.attachmentIds.map((id, i) => (
          <div className="attachment-row" key={id}>
            <button
              className="text-button"
              onClick={() =>
                void downloadPDF(id, files).catch((e) =>
                  setError(readableError(e)),
                )
              }
            >
              Download attached PDF {i + 1}
            </button>
            <button
              className="text-button"
              onClick={() =>
                change({
                  attachmentIds: r.attachmentIds.filter((x) => x !== id),
                  ...(r.state === "reviewed_paper"
                    ? { state: "in_progress" as const }
                    : {}),
                })
              }
            >
              Remove attachment {i + 1}
            </button>
          </div>
        ))}
      </details>
      <details className="research-details">
        <summary>Resolve reference identity</summary>
        <p className="muted">
          {item.identityStatus.replaceAll("_", " ")}. Original records are
          always retained. Combining cards shares review state and journals; it
          changes only the research denominator.
        </p>
        {state.catalog.possibleDuplicateCandidates
          .filter((g) =>
            g.reviewItemIds.some((id) => canonicalId(state, id) === item.id),
          )
          .map((g, i) => (
            <p key={i} className="identity-note">
              {g.note}
              <br />
              {g.reviewItemIds
                .map(
                  (id) =>
                    state.catalog.reviewItems.find((c) => c.id === id)
                      ?.displayCitation,
                )
                .join(" / ")}
            </p>
          ))}
        <label>
          Same reference as
          <select
            aria-label="Duplicate reference target"
            value={mergeTarget}
            onChange={(e) => setMergeTarget(e.target.value)}
          >
            <option value="">Choose an identified matching reference</option>
            {researchItems(state)
              .filter((c) => c.worldId === item.worldId && c.id !== item.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayCitation}
                </option>
              ))}
          </select>
        </label>
        <label>
          Identity evidence
          <input
            aria-label="Identity evidence"
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            placeholder="Why these entries identify the same work"
          />
        </label>
        <button
          className="button"
          disabled={!mergeTarget || !evidence.trim()}
          onClick={() => {
            try {
              onChange((s) =>
                mergeResearch(
                  updateResearch(s, item.id, {
                    verificationNote: [r.verificationNote, evidence]
                      .filter(Boolean)
                      .join("\n"),
                  }),
                  item.id,
                  mergeTarget,
                ),
              );
              setMergeTarget("");
              setEvidence("");
            } catch (e) {
              setError(readableError(e));
            }
          }}
        >
          Combine these review cards
        </button>
        {Object.keys(state.aliases)
          .filter((id) => canonicalId(state, id) === item.id)
          .map((id) => (
            <div className="identity-note" key={id}>
              <p>
                {state.catalog.reviewItems.find((c) => c.id === id)
                  ?.displayCitation ?? id}
              </p>
              <details>
                <summary>Retained metadata before combination</summary>
                <pre>{JSON.stringify(state.records[id], null, 2)}</pre>
              </details>
              <button
                className="text-button"
                onClick={() => onChange((s) => unlinkResearch(s, id))}
              >
                Separate this review card again
              </button>
            </div>
          ))}
        {item.referenceIds.length > 1 && (
          <div>
            <p>Separate an original entry from this provisional card:</p>
            {refs.map((ref) => (
              <button
                className="related-card"
                key={ref.id}
                onClick={() => onChange((s) => splitReference(s, ref.id))}
              >
                Separate entry {ref.indexEntryNumber} · {ref.rawCitation}
              </button>
            ))}
          </div>
        )}
      </details>
      <small className="research-id">Stable review ID · {item.id}</small>
    </article>
  );
}
