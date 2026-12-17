import type { Curriculum } from "./domain";
import { optionalCoursePackage } from "./course-content";
import type { Work } from "./lesson-model";
import {
  canonicalId,
  canReviewPaper,
  doiLink,
  researchItems,
  reviewRecord,
  type ResearchItem,
  type ResearchRecord,
  type ResearchState,
} from "./research";

export type WorkInfo = Pick<
  Work,
  | "id"
  | "canonical"
  | "title"
  | "kind"
  | "status"
  | "authors"
  | "year"
  | "doi"
  | "authority"
  | "cards"
  | "reading"
  | "pages"
> & { lesson: string; cited: boolean; topics: string[] };
const works = (optionalCoursePackage("lessonWorks") ?? []) as WorkInfo[];
export function workKey(w: Pick<Work, "id" | "canonical">) {
  return "work:" + (w.canonical || w.id);
}
export function isPublication(w: Pick<Work, "kind" | "doi">) {
  if (
    /\b(book|chapter|textbook|atlas|manual|reading list|lecture companion)\b/i.test(
      w.kind,
    )
  )
    return false;
  return (
    !!doiLink(w.doi ?? "") ||
    (/\b(article|paper|journal|experiment|study|meta.analysis|systematic review)\b/i.test(
      w.kind,
    ) &&
      !/unidentified|incomplete|label|credit/i.test(w.kind))
  );
}
export function archivedWork(
  w: Pick<Work, "reading" | "cards" | "kind" | "doi">,
) {
  return !!(w.reading || w.cards?.length || isPublication(w));
}
// Bibliographic supplements can reference existing cards without having
// their own lesson in the archive. Keep those links working in older packages too.
const indexed = new Set(works.filter(archivedWork).map(workKey));
export function archiveTarget(w: Work) {
  const key = workKey(w);
  return indexed.has(key) ? key : w.cards?.[0];
}
type Course = {
  id: string;
  title: string;
  lessons: { id: string; title: string; range: string }[];
};
export type Entry = {
  id: string;
  key: string;
  ids: string[];
  cards: ResearchItem[];
  works: WorkInfo[];
  courses: Course[];
  search: string;
};
const unique = <T>(a: T[]) => Array.from(new Set(a));

// Existing cards remain the units of study progress. This is a presentation
// index over those cards and the verified books, never a rewrite of the catalog.
export function archiveEntries(
  state: ResearchState,
  curriculum: Curriculum,
  subjects?: string[],
  sources = works,
) {
  const catalog = state.catalog;
  const cards = researchItems(state);
  const refs = new Map(catalog.references.map((r) => [r.id, r]));
  const lessons = new Map(
    catalog.lectureBlocks.map((l) => [l.lectureBlockId, l]),
  );
  const offered = curriculum.worlds.filter(
    (w) => !subjects || subjects.includes(w.id),
  );
  const assigned = new Map<string, Set<string>>();
  const grouped = new Map<string, WorkInfo[]>();
  for (const w of sources) {
    if (!archivedWork(w)) continue;
    const key = workKey(w);
    const bucket = grouped.get(key) ?? [];
    bucket.push(w);
    grouped.set(key, bucket);
    for (const id of w.cards ?? []) {
      const card = canonicalId(state, id);
      const set = assigned.get(card) ?? new Set<string>();
      set.add(key);
      assigned.set(card, set);
    }
  }
  const bundles = new Map<string, ResearchItem[]>();
  for (const card of cards) {
    const keys = assigned.get(card.id);
    // A historic catch-all reference can point to multiple publications.
    // Preserve it separately, including any old notes. Never guess which work owns them.
    const key = keys?.size === 1 ? [...keys][0] : card.id;
    const list = bundles.get(key) ?? [];
    list.push(card);
    bundles.set(key, list);
  }
  for (const key of grouped.keys()) if (!bundles.has(key)) bundles.set(key, []);
  const entries: Entry[] = [];
  for (const [key, all] of bundles) {
    const linked = grouped.get(key) ?? [];
    const visible = all.filter((c) => offered.some((w) => w.id === c.worldId));
    const included = linked.filter((w) =>
      offered.some(
        (c) =>
          c.id === lessons.get(w.lesson)?.worldId ||
          c.lectureBlocks?.some((l) => l.id === w.lesson),
      ),
    );
    if (!visible.length && !included.length) continue;
    const courses: Course[] = [];
    for (const world of offered) {
      const local = visible.filter((c) => c.worldId === world.id);
      const blocks = world.lectureBlocks ?? [];
      const keys = unique([
        ...local.flatMap((c) => c.lectureBlockIds),
        ...included
          .filter(
            (w) =>
              lessons.get(w.lesson)?.worldId === world.id ||
              blocks.some((l) => l.id === w.lesson),
          )
          .map((w) => w.lesson),
      ]);
      if (!local.length && !keys.length) continue;
      const labels = keys
        .flatMap((id) => {
          const l = lessons.get(id);
          const title = l?.title || blocks.find((b) => b.id === id)?.title;
          if (!title) return [];
          const range = unique(l?.lectureRange ?? []).join("–");
          return [{ id, title, range }];
        })
        .sort(
          (a, b) =>
            blocks.findIndex((l) => l.id === a.id) -
            blocks.findIndex((l) => l.id === b.id),
        );
      courses.push({ id: world.id, title: world.title, lessons: labels });
    }
    const ids = all.map((c) => c.id);
    if (!ids.length) ids.push(key);
    const search = [
      ...courses.flatMap((c) => [
        c.title,
        ...c.lessons.flatMap((l) => [
          l.title,
          "Lecture " + l.range,
          "Lectures " + l.range,
        ]),
      ]),
      ...visible.flatMap((c) => [
        c.displayCitation,
        c.titleAsIndexed,
        c.authorsAsIndexed,
        c.yearAsIndexed,
        c.documentType,
        c.publicationAsSupplied,
        c.sourceCategory,
        c.doiAsPrinted,
        c.researchFocusAsIndexed,
        ...c.referenceIds.map((id) => refs.get(id)?.rawCitation),
      ]),
      ...included.flatMap((w) => [
        w.title,
        w.authors,
        w.year,
        w.kind,
        w.doi,
        w.status,
      ]),
    ]
      .join(" ")
      .toLocaleLowerCase();
    entries.push({
      key,
      id: ids[0],
      ids,
      cards: visible,
      works: included,
      courses,
      search,
    });
  }
  return entries;
}
export function matches(
  e: Entry,
  s: ResearchState,
  subject: string,
  lecture: string,
  query: string,
) {
  if (
    !e.courses.some(
      (c) =>
        (!subject || c.id === subject) &&
        (!lecture || c.lessons.some((l) => l.id === lecture)),
    )
  )
    return false;
  if (!query.trim()) return true;
  const extra = e.ids.flatMap((id) => {
    const r = s.records[id];
    return r
      ? [
          r.citation,
          r.authors,
          r.year,
          r.paperTitle,
          r.articleUrl,
          r.doi,
          ...Object.values(r.notes),
        ]
      : [];
  });
  return (e.search + " " + extra.join(" ").toLocaleLowerCase()).includes(
    query.trim().toLocaleLowerCase(),
  );
}
export type JournalField = "researchQuestion" | "method" | "keyFinding" | "personalNotes";
export function personalNotes(s: ResearchState, e: Entry, field: JournalField = "personalNotes") {
  return unique(
    e.ids.map((id) => s.records[id]?.notes[field]).filter(Boolean),
  ).join("\n\n");
}
export function updateNotes(s: ResearchState, e: Entry, text: string, field: JournalField = "personalNotes") {
  const records = { ...s.records };
  for (const id of e.ids) {
    const r = reviewRecord(s, id);
    records[id] = {
      ...r,
      notes: { ...r.notes, [field]: text },
      updatedAt: new Date().toISOString(),
    };
  }
  return { ...s, records };
}
export function canMark(s: ResearchState, e: Entry, id: string) {
  const r = reviewRecord(s, id);
  if (r.state === "reviewed_paper") return true;
  const item = researchItems(s).find((i) => i.id === id);
  const identified = e.works.some(
    (w) => isPublication(w) && !!(w.reading || doiLink(w.doi ?? "")),
  );
  if (!item) return identified || e.works.some(isPublication);
  return (
    identified ||
    (item.countsAsPaper !== false &&
      canReviewPaper(item, { ...r, paperAccessConfirmed: true }))
  );
}
export function setPaperReview(
  s: ResearchState,
  e: Entry,
  checked: boolean,
  now = new Date().toISOString(),
) {
  const records = { ...s.records };
  for (const id of e.ids) {
    const r = reviewRecord(s, id);
    if ((r.state === "reviewed_paper") === checked || !canMark(s, e, id))
      continue;
    const prior = r.beforePaper;
    const next: ResearchRecord = checked
      ? {
          ...r,
          state: "reviewed_paper",
          paperAccessConfirmed: true,
          reviewedAt: now,
          beforePaper: {
            state: r.state,
            reviewedAt: r.reviewedAt,
            confirmed: r.paperAccessConfirmed,
          },
        }
      : {
          ...r,
          state: prior?.state ?? "not_started",
          paperAccessConfirmed: prior?.confirmed ?? false,
          reviewedAt: prior?.reviewedAt ?? "",
          beforePaper: undefined,
        };
    records[id] = { ...next, updatedAt: now };
  }
  return { ...s, records };
}
