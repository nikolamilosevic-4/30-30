import { z } from "zod";
import { coursePackage, optionalCoursePackage } from "./course-content";
import type { Curriculum } from "./domain";
import { archivedSectionIds, excludedLevelIds, excludedTaskIds } from "./curriculum-cleanup";

export const reviewStates = [
  "not_started",
  "in_progress",
  "reviewed_paper",
  "reviewed_context",
  "needs_identification",
  "deferred",
] as const;
export type ReviewState = (typeof reviewStates)[number];
export const stateLabels: Record<ReviewState, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  reviewed_paper: "Paper reviewed",
  reviewed_context: "Lecture context reviewed",
  needs_identification: "Needs identification",
  deferred: "Deferred",
};
const ids = z.array(z.string().min(1));
const indexedMetadata = {
  sourceRecordId: z.string().optional(),
  sourceCategory: z.string().optional(),
  titleAsIndexed: z.string().optional(),
  documentType: z.string().optional(),
  researchFocusAsIndexed: z.string().optional(),
  attributionNote: z.string().nullable().optional(),
  qualifiedIdentification: z.boolean().optional(),
  countsAsPaper: z.boolean().optional(),
  authorsAsIndexed: z.string().optional(),
  yearAsIndexed: z.string().optional(),
  publicationAsSupplied: z.string().optional(),
  doiVerified: z.boolean().optional(),
  doiTranscriptionAsSupplied: z.string().optional(),
  doiVerificationSource: z.string().url().optional(),
};
const mappingSchema = z
  .object({
    slide: z.number().int().positive().optional(),
    pdfPages: z.string().optional(),
    slideLabel: z.string().optional(),
    mergedPdfPage: z.number().int().positive().optional(),
    mappedLectureBlockId: z.string(),
    levelIds: ids,
    candidateTaskIds: ids,
    status: z.string(),
    note: z.string().nullable(),
  })
  .passthrough()
  .refine((mapping) => !!(mapping.slide || mapping.pdfPages));
const referenceSchema = z
  .object({
    ...indexedMetadata,
    id: z.string(),
    worldId: z.string(),
    indexEntryNumber: z.union([z.number(), z.string().min(1)]),
    rawCitation: z.string(),
    entryType: z.string(),
    bibliographicVerification: z.string(),
    source: z
      .object({
        indexPdfPage: z.number(),
        originalFigure: z.boolean().optional(),
        lectureBlockId: z.string(),
        lectureRange: z.array(z.number()),
        filename: z.string(),
        slides: z.array(z.number()),
        pdfPages: ids.optional(),
        slideLabels: ids.optional(),
        annotation: z.string().nullable(),
        attributionStatus: z.enum(["D", "N", "I", "R", "B"]).optional(),
      })
      .passthrough(),
    slideMappings: z.array(mappingSchema),
    reviewItemId: z.string(),
    doiAsPrinted: z.string().optional(),
    doiUrl: z.string().optional(),
  })
  .passthrough();
const itemSchema = z
  .object({
    ...indexedMetadata,
    doiAsPrinted: z.string().nullable().optional(),
    doiUrl: z.string().nullable().optional(),
    id: z.string(),
    worldId: z.string(),
    displayCitation: z.string(),
    referenceIds: ids,
    identityStatus: z.string(),
    entryTypes: ids,
    lectureBlockIds: ids,
    linkedLevelIds: ids,
    resourceLevelIds: ids.optional(),
    candidateTaskIds: ids,
    primaryLevelId: z.string().nullable(),
    defaultReviewState: z.enum(reviewStates),
    defaultRequiredForCoreProgress: z.literal(false),
  })
  .passthrough();
const lectureSchema = z
  .object({
    worldId: z.string(),
    lectureBlockId: z.string(),
    lectureRange: z.array(z.number()),
    title: z.string(),
    sourceFilename: z.string(),
    referenceIds: ids,
    reviewItemIds: ids,
    outpostId: z.string().nullable(),
    indexedReferenceCount: z.number(),
    reviewCardCount: z.number(),
    noCitationRecoveredNote: z.string().nullable(),
  })
  .passthrough();
export const researchCatalogSchema = z
  .object({
    sourceRecords: z
      .array(
        z
          .object({
            id: z.string(),
            worldId: z.string(),
            citation: z.string(),
            title: z.string(),
            reviewItemId: z.string(),
            rawBibliographyRecord: z.string(),
          })
          .passthrough(),
      )
      .optional(),
    attributionStatusLegend: z.record(z.string(), z.string()).optional(),
    schemaVersion: z.literal(1),
    kind: z.literal("mindquest.research-expansion"),
    source: z
      .object({
        filename: z.string(),
        pageCount: z.number(),
        indexedReferenceCount: z.number(),
        bibliographicVerification: z.string(),
        scope: z.string(),
      })
      .passthrough(),
    design: z.record(z.string(), z.unknown()),
    stats: z
      .object({
        indexedReferences: z.number(),
        provisionalReviewCards: z.number(),
        researchOutposts: z.number(),
        worlds: z.array(
          z
            .object({
              worldId: z.string(),
              reviewCardCount: z.number(),
              indexedReferenceCount: z.number(),
              researchOutpostCount: z.number(),
            })
            .passthrough(),
        ),
      })
      .passthrough(),
    lectureBlocks: z.array(lectureSchema),
    references: z.array(referenceSchema),
    reviewItems: z.array(itemSchema),
    provisionalDuplicateGroups: z.array(
      z
        .object({
          reviewItemId: z.string(),
          referenceIds: ids,
          basis: z.string(),
        })
        .passthrough(),
    ),
    possibleDuplicateCandidates: z.array(
      z.object({ reviewItemIds: ids, note: z.string() }).passthrough(),
    ),
  })
  .passthrough();
export type ResearchCatalog = z.infer<typeof researchCatalogSchema>;
export type ResearchItem = z.infer<typeof itemSchema>;
export type ResearchReference = z.infer<typeof referenceSchema>;
function studyResearchCatalog(catalog: ResearchCatalog): ResearchCatalog {
  const references = catalog.references.map((ref) => ({
    ...ref,
    slideMappings: ref.slideMappings.map((mapping) => ({
      ...mapping,
      levelIds: mapping.levelIds.filter((id) => !excludedLevelIds.has(id)),
      candidateTaskIds: mapping.candidateTaskIds.filter((id) => !excludedTaskIds.has(id)),
    })),
  }));
  const lectureBlocks = catalog.lectureBlocks.map((lecture) =>
    archivedSectionIds.has(lecture.lectureBlockId) ? { ...lecture, outpostId: null } : lecture,
  );
  const reviewItems = catalog.reviewItems.map((item) => {
    const linkedLevelIds = item.linkedLevelIds.filter((id) => !excludedLevelIds.has(id));
    return {
      ...item,
      linkedLevelIds,
      candidateTaskIds: item.candidateTaskIds.filter((id) => !excludedTaskIds.has(id)),
      primaryLevelId: item.primaryLevelId && excludedLevelIds.has(item.primaryLevelId)
        ? linkedLevelIds[0] ?? null : item.primaryLevelId,
    };
  });
  return {
    ...catalog,
    references,
    reviewItems,
    lectureBlocks,
    stats: {
      ...catalog.stats,
      researchOutposts: lectureBlocks.filter((lecture) => lecture.outpostId).length,
      worlds: catalog.stats.worlds.map((w) => ({ ...w,
        researchOutpostCount: lectureBlocks.filter((lecture) => lecture.worldId === w.worldId && lecture.outpostId).length,
      })),
    },
  };
}
const original = researchCatalogSchema.parse(coursePackage("research"));
const cognitive = researchCatalogSchema.parse(coursePackage("cognitiveResearch"));
const bridging = optionalCoursePackage("bridging") && optionalCoursePackage("bridgingResearch");
const stimulation = bridging && optionalCoursePackage("stimulation") && optionalCoursePackage("stimulationResearch");
const language = stimulation && optionalCoursePackage("programmingCs") && optionalCoursePackage("language") && optionalCoursePackage("languageResearch");
const dementia = language && optionalCoursePackage("dementia") && optionalCoursePackage("dementiaResearch");
const catalogs = [
  original,
  cognitive,
  ...(bridging ? [researchCatalogSchema.parse(bridging)] : []),
  ...(stimulation ? [researchCatalogSchema.parse(stimulation)] : []),
  ...(language ? [researchCatalogSchema.parse(language)] : []),
  ...(dementia ? [researchCatalogSchema.parse(dementia)] : []),
];
export const legacyResearchCatalog = original;
export const cognitiveResearchCatalog = cognitive;
export const researchCatalog = studyResearchCatalog(researchCatalogSchema.parse({
  ...original,
  sourcePackages: catalogs.map((p) =>
    Object.fromEntries(
      Object.entries(p).filter(
        ([k]) =>
          ![
            "references",
            "reviewItems",
            "lectureBlocks",
            "sourceRecords",
          ].includes(k),
      ),
    ),
  ),
  sourceRecords: catalogs.flatMap((p) => p.sourceRecords ?? []),
  attributionStatusLegend: cognitive.attributionStatusLegend,
  references: catalogs.flatMap((p) => p.references),
  reviewItems: catalogs.flatMap((p) => p.reviewItems),
  lectureBlocks: catalogs.flatMap((p) => p.lectureBlocks),
  provisionalDuplicateGroups: catalogs.flatMap((p) => p.provisionalDuplicateGroups),
  possibleDuplicateCandidates: catalogs.flatMap((p) => p.possibleDuplicateCandidates),
  stats: {
    indexedReferences: catalogs.flatMap((p) => p.references).length,
    provisionalReviewCards: catalogs.flatMap((p) => p.reviewItems).length,
    researchOutposts: catalogs.flatMap((p) => p.lectureBlocks).filter((l) => l.outpostId).length,
    slideOccurrences: catalogs.flatMap((p) => p.references).reduce(
      (n, r) => n + r.slideMappings.length,
      0,
    ),
    bibliographyRecords: catalogs.flatMap((p) => p.sourceRecords ?? []).length,
    worlds: catalogs.flatMap((p) => p.stats.worlds).sort(
      (a, b) => Number(a.worldOrder) - Number(b.worldOrder),
    ),
  },
}));
export const noteFields = {
  researchQuestion: "Research question",
  method: "Methodology",
  keyFinding: "Key findings",
  connectionToLecture: "Connection to lecture material",
  personalNotes: "Personal notes",
} as const;
const notesSchema = z.object({
  researchQuestion: z.string().default(""),
  method: z.string().default(""),
  keyFinding: z.string().default(""),
  connectionToLecture: z.string().default(""),
  personalNotes: z.string().default(""),
});
const recordSchema = z.object({
  // Restore the exact previous context and date when a paper is unchecked.
  beforePaper: z.object({state:z.enum(reviewStates),reviewedAt:z.string(),confirmed:z.boolean()}).optional(),
  state: z.enum(reviewStates).default("not_started"),
  notes: notesSchema.default({
    researchQuestion: "",
    method: "",
    keyFinding: "",
    connectionToLecture: "",
    personalNotes: "",
  }),
  citation: z.string().default(""),
  authors: z.string().default(""),
  year: z.string().default(""),
  paperTitle: z.string().default(""),
  referenceType: z.string().default(""),
  verification: z
    .enum([
      "not_independently_verified",
      "verified_by_user",
      "needs_correction",
    ])
    .default("not_independently_verified"),
  verificationNote: z.string().default(""),
  doi: z.string().default(""),
  articleUrl: z.string().default(""),
  paperAccessConfirmed: z.boolean().default(false),
  attachmentIds: ids.default([]),
  updatedAt: z.string().default(""),
  reviewedAt: z.string().default(""),
});
export type ResearchRecord = z.infer<typeof recordSchema>;
export const emptyRecord = (): ResearchRecord => recordSchema.parse({});
export const researchStateSchema = z
  .object({
    catalog: researchCatalogSchema,
    records: z.record(z.string(), recordSchema),
    aliases: z.record(z.string(), z.string()),
    splits: z.record(z.string(), z.string()),
  })
  .superRefine((s, ctx) => {
    const worlds = new Map(s.catalog.reviewItems.map((c) => [c.id, c.worldId]));
    for (const [refId, id] of Object.entries(s.splits)) {
      const ref = s.catalog.references.find((r) => r.id === refId);
      if (!ref || worlds.has(id)) {
        ctx.addIssue({
          code: "custom",
          message: "Invalid separated research identity",
        });
      } else worlds.set(id, ref.worldId);
    }
    for (const id of Object.keys(s.aliases)) {
      if (
        !worlds.has(id) ||
        !worlds.has(s.aliases[id]) ||
        worlds.get(id) !== worlds.get(s.aliases[id])
      )
        ctx.addIssue({
          code: "custom",
          message:
            "Research identity links must refer to cards in the same course",
        });
      const seen = new Set<string>();
      let at = id;
      while (s.aliases[at]) {
        if (seen.has(at)) {
          ctx.addIssue({
            code: "custom",
            message: "Research identity links contain a cycle",
          });
          break;
        }
        seen.add(at);
        at = s.aliases[at];
      }
    }
  });
export type ResearchState = z.infer<typeof researchStateSchema>;
export const initialResearch = (): ResearchState => ({
  catalog: structuredClone(researchCatalog),
  records: {},
  aliases: {},
  splits: {},
});
export const reviewed = (s: ReviewState) =>
  s === "reviewed_paper" || s === "reviewed_context";
export function canonicalId(s: ResearchState, id: string) {
  const seen = new Set<string>();
  while (s.aliases[id] && !seen.has(id)) {
    seen.add(id);
    id = s.aliases[id];
  }
  return id;
}
export function reviewRecord(s: ResearchState, id: string) {
  const key = canonicalId(s, id);
  if (s.records[key]) return s.records[key];
  const initial = emptyRecord();
  if (key.startsWith("human-language-")) {
    const item = s.catalog.reviewItems.find((card) => card.id === key);
    if (item) initial.state = item.defaultReviewState;
  }
  return initial;
}
const itemCache = new WeakMap<ResearchState, ResearchItem[]>();
// Original records are immutable. Corrections and identity decisions are separate overlays.
export function researchItems(s: ResearchState): ResearchItem[] {
  const cached = itemCache.get(s);
  if (cached) return cached;
  const cards = s.catalog.reviewItems.map((c) => ({
    ...c,
    referenceIds: c.referenceIds.filter((id) => !s.splits[id]),
  }));
  for (const [refId, id] of Object.entries(s.splits)) {
    const ref = s.catalog.references.find((r) => r.id === refId);
    if (!ref) continue;
    const levels = [...new Set(ref.slideMappings.flatMap((m) => m.levelIds))];
    cards.push({
      ...s.catalog.reviewItems.find((c) => c.id === ref.reviewItemId),
      id,
      worldId: ref.worldId,
      displayCitation: ref.rawCitation,
      referenceIds: [ref.id],
      identityStatus: "separated_by_user",
      resourceLevelIds: undefined,
      entryTypes: [ref.entryType],
      lectureBlockIds: [ref.source.lectureBlockId],
      linkedLevelIds: levels,
      candidateTaskIds: [
        ...new Set(ref.slideMappings.flatMap((m) => m.candidateTaskIds)),
      ],
      primaryLevelId: levels[0] ?? null,
      defaultReviewState: "not_started",
      defaultRequiredForCoreProgress: false,
    });
  }
  const groups = new Map<string, ResearchItem>();
  for (const c of cards.filter((c) => c.referenceIds.length || c.resourceLevelIds?.length)) {
    const id = canonicalId(s, c.id);
    const root = cards.find((x) => x.id === id) ?? c;
    const refs = c.referenceIds
      .map((refId) => s.catalog.references.find((r) => r.id === refId)!)
      .filter(Boolean);
    const fields = {
      referenceIds: c.referenceIds,
      lectureBlockIds: [...new Set(refs.map((r) => r.source.lectureBlockId))],
      linkedLevelIds: [
        ...new Set(
          refs.flatMap((r) => r.slideMappings.flatMap((m) => m.levelIds)),
        ),
      ],
      candidateTaskIds: [
        ...new Set(
          refs.flatMap((r) =>
            r.slideMappings.flatMap((m) => m.candidateTaskIds),
          ),
        ),
      ],
      entryTypes: refs.length ? [...new Set(refs.map((r) => r.entryType))] : c.entryTypes,
    };
    const prior = groups.get(id);
    if (!prior) groups.set(id, { ...root, id, ...fields });
    else {
      for (const k of [
        "referenceIds",
        "lectureBlockIds",
        "linkedLevelIds",
        "candidateTaskIds",
        "entryTypes",
      ] as const)
        prior[k] = [...new Set([...prior[k], ...fields[k]])];
    }
    if (c.resourceLevelIds?.length) {
      const merged = groups.get(id)!;
      merged.resourceLevelIds = [...new Set([...(merged.resourceLevelIds ?? []), ...c.resourceLevelIds])];
    }
  }
  const result = [...groups.values()];
  itemCache.set(s, result);
  return result;
}
export function researchMetrics(
  s: ResearchState,
  worldId?: string,
  lectureId?: string,
) {
  const cards = researchItems(s).filter(
    (c) =>
      (!worldId || c.worldId === worldId) &&
      (!lectureId || c.lectureBlockIds.includes(lectureId)),
  );
  const paper = cards.filter(
      (c) => reviewRecord(s, c.id).state === "reviewed_paper",
    ).length,
    context = cards.filter(
      (c) => reviewRecord(s, c.id).state === "reviewed_context",
    ).length;
  const papers = cards.filter((card) => card.countsAsPaper !== false);
  return {
    total: cards.length,
    done: paper + context,
    paper,
    papersRead: papers.filter(
      (card) => reviewRecord(s, card.id).state === "reviewed_paper",
    ).length,
    paperTotal: papers.length,
    context,
    percent: cards.length ? ((paper + context) / cards.length) * 100 : 0,
  };
}
export function safeArticleUrl(value: string) {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
export function doiLink(value: string) {
  const doi = value.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  return /^10\.\d{4,9}\/\S+$/i.test(doi)
    ? `https://doi.org/${encodeURI(doi).replaceAll("#", "%23").replaceAll("?", "%3F")}`
    : null;
}
export function canReviewPaper(c: ResearchItem, r: ResearchRecord) {
  // The citation on a slide can be qualified even when the publication itself is verified.
  const verifiedPublication = c.countsAsPaper === true &&
    c.doiVerified === true &&
    !!doiLink(c.doiAsPrinted ?? "");
  const uncertain =
    (c.qualifiedIdentification && !verifiedPublication) ||
    c.entryTypes.some((t) =>
      [
        "unpublished",
        "incomplete_identification",
        "thesis_unidentified",
        "historical_context",
        "book_or_course_reading",
        "unresolved_citation",
        "teaching_historical_illustrative",
      ].includes(t),
    );
  return (
    r.paperAccessConfirmed &&
    (!uncertain ||
      !!(
        safeArticleUrl(r.articleUrl) ||
        doiLink(r.doi) ||
        r.attachmentIds.length
      ))
  );
}
export function updateResearch(
  s: ResearchState,
  id: string,
  patch: Partial<ResearchRecord>,
  now = new Date().toISOString(),
): ResearchState {
  const key = canonicalId(s, id),
    prior = reviewRecord(s, key),
    next = recordSchema.parse({ ...prior, ...patch, updatedAt: now });
  const item = researchItems(s).find((c) => c.id === key);
  if (!item) throw Error("Unknown research card");
  if (next.state === "reviewed_paper" && !canReviewPaper(item, next))
    throw Error(
      "Confirm access to the paper itself. For incomplete or unavailable references, attach an identified source or review lecture context.",
    );
  if (patch.state && patch.state !== prior.state)
    next.reviewedAt = reviewed(next.state) ? now : "";
  return { ...s, records: { ...s.records, [key]: next } };
}
export function mergeResearch(
  s: ResearchState,
  from: string,
  to: string,
): ResearchState {
  from = canonicalId(s, from);
  to = canonicalId(s, to);
  if (from === to) return s;
  const cards = researchItems(s),
    a = cards.find((c) => c.id === from),
    b = cards.find((c) => c.id === to);
  if (!a || !b || a.worldId !== b.worldId)
    throw Error("Choose a different card in the same course");
  const x = reviewRecord(s, from),
    y = reviewRecord(s, to);
  const state =
    reviewed(x.state) || reviewed(y.state)
      ? x.state === "reviewed_context" || y.state === "reviewed_context"
        ? "reviewed_context"
        : "reviewed_paper"
      : x.state === "in_progress" || y.state === "in_progress"
        ? "in_progress"
        : y.state;
  const notes = { ...y.notes };
  for (const k of Object.keys(noteFields) as (keyof typeof noteFields)[])
    if (x.notes[k] && x.notes[k] !== y.notes[k])
      notes[k] = [y.notes[k], `[${a.displayCitation}]\n${x.notes[k]}`]
        .filter(Boolean)
        .join("\n\n");
  const next: ResearchState = {
    ...s,
    aliases: { ...s.aliases, [from]: to },
    records: {
      ...s.records,
      [from]: x,
      [to]: {
        ...y,
        state,
        notes,
        paperAccessConfirmed: x.paperAccessConfirmed || y.paperAccessConfirmed,
        articleUrl: y.articleUrl || x.articleUrl,
        doi: y.doi || x.doi,
        attachmentIds: [...new Set([...x.attachmentIds, ...y.attachmentIds])],
        updatedAt: new Date().toISOString(),
        reviewedAt: [x.reviewedAt, y.reviewedAt].sort().at(-1) ?? "",
      },
    },
  };
  const merged = researchItems(next).find((c) => c.id === to)!;
  if (
    next.records[to].state === "reviewed_paper" &&
    !canReviewPaper(merged, next.records[to])
  ) {
    next.records[to].state = "in_progress";
    next.records[to].reviewedAt = "";
  }
  return next;
}
export function unlinkResearch(s: ResearchState, id: string) {
  if (!s.aliases[id]) return s;
  const aliases = { ...s.aliases };
  delete aliases[id];
  const shared = reviewRecord(s, id);
  const next = {
    ...s,
    aliases,
    records: {
      ...s.records,
      [id]: {
        ...shared,
        ...s.records[id],
        state: shared.state,
        notes: { ...shared.notes },
        attachmentIds: [...shared.attachmentIds],
        paperAccessConfirmed: shared.paperAccessConfirmed,
        reviewedAt: shared.reviewedAt,
        updatedAt: new Date().toISOString(),
      },
    },
  };
  const item = researchItems(next).find((c) => c.id === id);
  if (
    item &&
    next.records[id].state === "reviewed_paper" &&
    !canReviewPaper(item, next.records[id])
  ) {
    next.records[id].state = "in_progress";
    next.records[id].reviewedAt = "";
  }
  return next;
}
export function splitReference(s: ResearchState, refId: string) {
  if (s.splits[refId]) return s;
  const ref = s.catalog.references.find((r) => r.id === refId);
  if (!ref) throw Error("Unknown source entry");
  const id = `separate-${refId}`;
  return {
    ...s,
    splits: { ...s.splits, [refId]: id },
    records: {
      ...s.records,
      [id]: structuredClone(reviewRecord(s, ref.reviewItemId)),
    },
  };
}
export function reconcileResearch(
  s: ResearchState,
  incoming = researchCatalog,
): ResearchState {
  const append = <T extends { id: string }>(old: T[], next: T[]) => [
    ...old.map((x) => next.find((n) => n.id === x.id) ?? x),
    ...next.filter((x) => !old.some((o) => o.id === x.id)),
  ];
  const lectures = [...s.catalog.lectureBlocks];
  const incomingReferences = new Map(incoming.references.map((r) => [r.id, r]));
  for (const l of incoming.lectureBlocks) {
    const i = lectures.findIndex((x) => x.lectureBlockId === l.lectureBlockId);
    if (i < 0) lectures.push(l);
    else {
      // Reassign corrected occurrences without resurrecting their former outpost
      // membership. Preserve any extra references supplied by a personal backup.
      const retained = lectures[i].referenceIds.filter((id) => !incomingReferences.has(id));
      const extraCards = s.catalog.references
        .filter((r) => retained.includes(r.id))
        .map((r) => r.reviewItemId);
      lectures[i] = {
        ...l,
        referenceIds: [...l.referenceIds, ...retained],
        reviewItemIds: [...new Set([...l.reviewItemIds, ...extraCards])],
      };
    }
  }
  return {
    ...s,
    catalog: studyResearchCatalog({
      ...incoming,
      references: append(s.catalog.references, incoming.references),
      reviewItems: append(s.catalog.reviewItems, incoming.reviewItems),
      sourceRecords: append(
        s.catalog.sourceRecords ?? [],
        incoming.sourceRecords ?? [],
      ),
      lectureBlocks: lectures,
    }),
  };
}
export function validateResearch(c: ResearchCatalog, core: Curriculum) {
  const fail = (m: string) => {
    throw Error(m);
  };
  for (const values of [
    (c.sourceRecords ?? []).map((r) => r.id),
    c.references.map((r) => r.id),
    c.reviewItems.map((r) => r.id),
    c.lectureBlocks.map((l) => l.lectureBlockId),
    c.lectureBlocks.flatMap((l) => (l.outpostId ? [l.outpostId] : [])),
  ])
    if (new Set(values).size !== values.length) fail("Duplicate research IDs");
  for (const record of c.sourceRecords ?? []) {
    if (
      !c.reviewItems.some(
        (i) =>
          i.id === record.reviewItemId &&
          i.worldId === record.worldId &&
          i.sourceRecordId === record.id,
      )
    )
      fail(`Unassigned bibliography record: ${record.id}`);
  }
  for (const r of c.references) {
    if (
      r.sourceRecordId &&
      !c.sourceRecords?.some(
        (s) =>
          s.id === r.sourceRecordId &&
          s.reviewItemId === r.reviewItemId &&
          s.worldId === r.worldId,
      )
    )
      fail(`Unknown bibliography record: ${r.id}`);
    const w = core.worlds.find((w) => w.id === r.worldId);
    const knownSection = (id: string) => (
      !!w?.lectureBlocks?.some((l) => l.id === id) ||
      (w?.id === "human-language" && archivedSectionIds.has(id))
    );
    if (!knownSection(r.source.lectureBlockId))
      fail(`Unknown research lecture: ${r.id}`);
    if (
      !c.reviewItems.some(
        (i) => i.id === r.reviewItemId && i.referenceIds.includes(r.id),
      )
    )
      fail(`Unassigned reference: ${r.id}`);
    if (
      JSON.stringify(r.source.slides) !==
      JSON.stringify(r.slideMappings.flatMap((m) => m.slide ?? []))
    )
      fail(`Missing slide occurrences: ${r.id}`);
    if (
      JSON.stringify(r.source.pdfPages ?? []) !==
      JSON.stringify(r.slideMappings.flatMap((m) => m.pdfPages ?? []))
    )
      fail(`Missing PDF page occurrences: ${r.id}`);
    for (const m of r.slideMappings) {
      if (!knownSection(m.mappedLectureBlockId))
        fail("Unknown mapped lecture");
      for (const id of m.levelIds)
        if (!w!.levels.some((l) => l.id === id))
          fail(`Unknown linked checkpoint ${id}`);
      for (const id of m.candidateTaskIds)
        if (!w!.levels.some((l) => l.tasks.some((t) => t.id === id)))
          fail(`Unknown candidate task ${id}`);
    }
  }
  for (const item of c.reviewItems) {
    for (const id of item.referenceIds)
      if (
        !c.references.some(
          (r) =>
            r.id === id &&
            r.reviewItemId === item.id &&
            r.worldId === item.worldId,
        )
      )
        fail(`Invalid card reference: ${id}`);
    const refs = c.references.filter((r) => item.referenceIds.includes(r.id));
    for (const [actual, expected] of [
      [
        item.linkedLevelIds,
        refs.flatMap((r) => r.slideMappings.flatMap((m) => m.levelIds)),
      ],
      [item.lectureBlockIds, refs.map((r) => r.source.lectureBlockId)],
      [
        item.candidateTaskIds,
        refs.flatMap((r) => r.slideMappings.flatMap((m) => m.candidateTaskIds)),
      ],
    ])
      if (
        JSON.stringify([...new Set(actual)].sort()) !==
        JSON.stringify([...new Set(expected)].sort())
      )
        fail(`Inconsistent card mappings: ${item.id}`);
  }
  for (const l of c.lectureBlocks) {
    const refs = c.references.filter(
      (r) => r.source.lectureBlockId === l.lectureBlockId,
    );
    if (
      l.referenceIds.length !== refs.length ||
      l.referenceIds.some((id) => !refs.some((r) => r.id === id)) ||
      !!l.outpostId !== (!!refs.length && !archivedSectionIds.has(l.lectureBlockId)) ||
      l.reviewItemIds.length !== new Set(refs.map((r) => r.reviewItemId)).size
    )
      fail(`Invalid outpost membership: ${l.lectureBlockId}`);
  }
  return {
    references: c.references.length,
    cards: c.reviewItems.length,
    outposts: c.lectureBlocks.filter((l) => l.outpostId).length,
    occurrences: c.references.reduce((n, r) => n + r.slideMappings.length, 0),
  };
}
