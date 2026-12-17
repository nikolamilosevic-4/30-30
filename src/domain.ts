import { z } from "zod";
import { readingHouse, readingComplete, readingProgress, withReadingCredit } from "./mandatory-readings";
import { coursePackage, optionalCoursePackage } from "./course-content";
import { applyAcademicCleanup } from "./curriculum-cleanup";
import { campusPrograms, campusWorldId } from "./campus-design";
const rawSeed = coursePackage("programming") as { worlds: { id: string }[] };
const neuralCurriculum = coursePackage("neural") as { id: string };
const evolutionCurriculum = coursePackage("evolution") as { id: string };
const cognitiveCurriculum = coursePackage("cognitive") as { id: string };
const reasoningCurriculum = coursePackage("reasoning") as { id: string };
const bridgingCurriculum = optionalCoursePackage("bridgingResearch") ? optionalCoursePackage("bridging") : undefined;
const stimulationCurriculum =
  bridgingCurriculum && optionalCoursePackage("stimulationResearch")
    ? optionalCoursePackage("stimulation")
    : undefined;
const programmingCsCurriculum = stimulationCurriculum
  ? optionalCoursePackage("programmingCs")
  : undefined;
const languageCurriculum = programmingCsCurriculum && optionalCoursePackage("languageResearch")
  ? optionalCoursePackage("language")
  : undefined;
const dementiaCurriculum = languageCurriculum && optionalCoursePackage("dementiaResearch")
  ? optionalCoursePackage("dementia") as Omit<World, "order"> | undefined
  : undefined;

const id = z
  .string()
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/,
    "Use letters, numbers, hyphens or underscores for IDs",
  );
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((v) => {
    const d = new Date(v + "T12:00:00Z");
    return !isNaN(+d) && d.toISOString().slice(0, 10) === v;
  }, "Not a valid calendar date");
const slideSourceSchema = z
  .object({
    slideRange: z.string().min(1).optional(),
    pdfPages: z.string().min(1).optional(),
    focusPages: z.string().min(1).optional(),
    sourceElement: z.string().optional(),
    originalText: z.string().optional(),
    embeddedFigures: z.boolean().optional(),
    pageAssets: z.array(z.object({ page: z.number().int().positive(), id })).optional(),
    outlinePage: z.number().int().positive().optional(),
    originalOnly: z.boolean().optional(),
    topicNumber: z.string().optional(),
    subtopicNumber: z.string().optional(),
    slideNumber: z.number().int().positive().optional(),
    sourceFilename: z.string().optional(),
    slideLabel: z.string().optional(),
    mergedPdfPage: z.number().int().positive().optional(),
    mergedPdfPageStart: z.number().int().positive().optional(),
    mergedPdfPageEnd: z.number().int().positive().optional(),
    slideClassification: z.string().optional(),
    notes: z.array(z.string()).optional(),
    researchLinksAsPrinted: z.array(z.string()).optional(),
    visualMaterial: z.array(z.string()).optional(),
    researchReviewItemIds: z.array(id).optional(),
    isVisualOrTransition: z.boolean().optional(),
  })
  .passthrough()
  .refine((source) => !!(source.slideRange || source.pdfPages) && !!(source.originalOnly || source.outlinePage), "Supply a slide or PDF page reference.");
const lectureBlockSchema = z
  .object({
    id,
    order: z.number().int().positive(),
    title: z.string().min(1),
    lectureRange: z.tuple([
      z.number().int().positive(),
      z.number().int().positive(),
    ]),
    outlinePageStart: z.number().int().positive(),
    outlinePageEnd: z.number().int().positive(),
    levelIds: z.array(id),
    levelCount: z.number().int().nonnegative(),
    taskCount: z.number().int().nonnegative(),
    courseSectionId: id.optional(),
    facultyBlockId: id.optional(),
    instructor: z.string().optional(),
    overview: z.string().optional(),
    centralIdea: z.string().optional(),
    teachingBlockId: id.optional(),
    teachingBlockPart: z.number().int().positive().optional(),
    referenceMapAsSupplied: z.array(z.string()).optional(),
    referenceMap: z.array(z.string()).optional(),
    slideCount: z.number().int().nonnegative().optional(),
    sourceFilename: z.string().optional(),
  })
  .passthrough();
const courseSectionSchema = z
  .object({
    id,
    facultyBlockId: id.optional(),
    order: z.number().int().positive(),
    title: z.string().min(1),
    lectureBlockIds: z.array(id).min(1),
    lectureRange: z.tuple([
      z.number().int().positive(),
      z.number().int().positive(),
    ]),
    lectureCount: z.number().int().positive(),
    levelCount: z.number().int().nonnegative(),
    taskCount: z.number().int().nonnegative(),
    slideCount: z.number().int().nonnegative(),
  })
  .passthrough();
const facultyBlockSchema = courseSectionSchema.extend({
  courseSectionIds: z.array(id).min(1),
});
const taskSchema = z
  .object({
    id,
    title: z.string().trim().min(1),
    required: z.boolean(),
    description: z.string().optional(),
    prerequisiteTaskIds: z.array(id).default([]),
    provisionalTitle: z.boolean().optional(),
    completed: z.boolean().optional(),
    url: z.string().url().startsWith("https://").optional(),
    source: slideSourceSchema.optional(),
  })
  .passthrough();
const levelSchema = z
  .object({
    id,
    order: z.number().int().positive(),
    title: z.string().trim().min(1),
    type: z.enum([
      "lesson",
      "assignment",
      "certificate_collection",
      "final_challenge",
      "milestone",
    ]),
    prerequisiteLevelIds: z.array(id).default([]),
    tasks: z.array(taskSchema).min(1),
    introduction: z.string().optional(),
    // A unit is an ordered view of the existing checklist, never a new saved ID.
    studyUnits: z.array(z.object({
      title: z.string().trim().min(1),
      taskIds: z.array(id).min(1),
      additionalSources: z.array(z.object({
        title: z.string(),
        description: z.string(),
        slideNumber: z.number().int().positive(),
        outlinePage: z.number().int().positive(),
      })).optional(),
    })).optional(),
    note: z.string().optional(),
    deadline: z.object({
      label: z.string().min(1),
      certainty: z.enum(["reported", "tentative"]),
    }).optional(),
    lectureBlockId: id.optional(),
    campusProgram: z.enum(campusPrograms).optional(),
    source: slideSourceSchema.optional(),
    resource: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("reading"),
        purpose: z.string(),
        papers: z.array(z.object({ id, filename: z.string().optional() })).min(1),
      }),
      z.object({ kind: z.literal("videos") }),
      z.object({ kind: z.literal("repository"), url: z.string().url().startsWith("https://") }),
      z.object({
        kind: z.literal("completion"),
        routeStop: z.object({
          afterLevelId: id,
          point: z.number().gt(0).lt(1),
          side: z.union([z.literal(-1), z.literal(1)]),
          number: z.number().int().positive(),
        }).optional(),
      }),
    ]).optional(),
  })
  .passthrough();
export const examSchema = z
  .object({
    date: dateSchema.nullish(),
    registrationOpens: dateSchema.nullish(),
    registrationCloses: dateSchema.nullish(),
    session: z.number().int().positive().default(1),
    startTime: z.null().optional(),
    location: z.string().nullable().optional(),
  })
  .passthrough()
  .refine(
    (e) => !e.registrationOpens || !e.registrationCloses || e.registrationOpens <= e.registrationCloses,
    "Registration must open on or before it closes",
  );
export const worldSchema = z
  .object({
    id,
    order: z.number().int().positive(),
    title: z.string().trim().min(1),
    theme: z
      .object({ name: z.string().trim().min(1), description: z.string() })
      .passthrough(),
    exam: examSchema.nullable(),
    assessmentSummary: z.string().optional(),
    hasFinalExam: z.boolean().optional(),
    examFormat: z.object({
      kind: z.string(),
      components: z.array(z.object({
        title: z.string(),
        credits: z.number().positive(),
        minimumGrade: z.number().int().min(0).max(30),
      })).min(1),
      gradeRule: z.string(),
    }).optional(),
    progressionUnit: z.literal("topics").optional(),
    syllabusStatus: z.enum(["ready", "pending"]),
    levels: z.array(levelSchema),
    lectureBlocks: z.array(lectureBlockSchema).optional(),
    courseSections: z.array(courseSectionSchema).optional(),
    facultyBlocks: z.array(facultyBlockSchema).optional(),
    source: z
      .object({
        slideNumberConvention: z.string().optional(),
        documentTitle: z.string().optional(),
        crossPresentationConnections: z.array(z.string()).optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();
const curriculumSchema = z
  .object({
    schemaVersion: z.literal(1),
    appName: z.string(),
    timezone: z.literal("Europe/Rome"),
    worlds: z.array(worldSchema).min(5),
    initialProgress: z.object({
      completedTaskIds: z.array(id),
      registrationStatusByWorld: z.record(
        z.string(),
        z.enum(["registered", "not_marked_registered"]),
      ),
      examStatusByWorld: z.record(
        z.string(),
        z.enum(["pending", "taken", "passed"]),
      ),
    }),
  })
  .passthrough();
export type Task = z.infer<typeof taskSchema>;
export type Level = z.infer<typeof levelSchema>;
export type World = z.infer<typeof worldSchema>;
export type Curriculum = z.infer<typeof curriculumSchema>;
export type Exam = z.infer<typeof examSchema>;
export type ExamStatus = "pending" | "taken" | "passed";
export const WORLD_IDS = [
  "programming",
  "neural-foundations",
  "comparative-neuroanatomy",
  "cognitive-neuroscience",
  "reasoning-decision-making",
  "bridging-fbn",
  "brain-stimulation-multimodal",
  "programming-cs",
  "human-language",
  campusWorldId,
];
export const SUBJECT_NAMES = [
  "Introduction to Computer Programming for FBN (MATLAB)",
  "Neural Foundations of Human Behavior",
  "Comparative Neuroanatomy & Evolution",
  "Foundations of Cognitive Psychology and Neuroscience I",
  "Advanced Topics in Reasoning and Decision-Making",
  "Bridging to FBN",
  "Brain Stimulation and Multimodal Electrophysiological Recording",
  "Intro to Computer Programming for CS (Matlab)",
  "Introduction to Human Language",
  "Cognitive Impairment and Dementia",
];
export function isProgrammingWorld(world: World) {
  return world.id === "programming" || world.id === "programming-cs";
}
export function parseCurriculum(value: unknown): Curriculum {
  const c = applyAcademicCleanup(curriculumSchema.parse(value));
  const allIds = new Set<string>();
  const claim = (s: string) => {
    if (allIds.has(s))
      throw Error(
        `Duplicate ID: ${s}. Each world, level and task needs a unique stable ID.`,
      );
    allIds.add(s);
  };
  c.worlds.sort((a, b) => a.order - b.order);
  c.worlds.forEach((w, index) => {
    if (w.id !== WORLD_IDS[index] || w.order !== index + 1)
      throw Error("Keep the supported world IDs in their original order.");
    // Display-name migration applies equally to legacy saves, new imports and backups.
    // IDs, topics, dates and completion records remain independent of subject names.
    w.title = SUBJECT_NAMES[index];
    w.theme.name = SUBJECT_NAMES[index];
    claim(w.id);
    if ((w.syllabusStatus === "pending") !== (w.levels.length === 0))
      throw Error(
        `${w.title}: pending worlds must have no levels; worlds with levels must be ready.`,
      );
    const orders = new Set<number>();
    const graph = new Map<string, string[]>();
    const levels = new Set(w.levels.map((l) => l.id));
    const tasks = new Set(w.levels.flatMap((l) => l.tasks.map((t) => t.id)));
    if (w.lectureBlocks?.length) {
      const assigned = new Set<string>();
      const blockOrders = new Set<number>();
      w.lectureBlocks
        .sort((a, b) => a.order - b.order)
        .forEach((block) => {
          claim(block.id);
          if (blockOrders.has(block.order))
            throw Error(`${w.title}: duplicate region order.`);
          blockOrders.add(block.order);
          if (block.levelCount !== block.levelIds.length)
            throw Error(`${block.title}: region level count does not match.`);
          let taskCount = 0;
          block.levelIds.forEach((levelId) => {
            const level = w.levels.find((l) => l.id === levelId);
            if (
              !level ||
              assigned.has(levelId) ||
              level.lectureBlockId !== block.id
            )
              throw Error(
                `${block.title}: each region level must exist and belong to exactly one matching lecture block.`,
              );
            assigned.add(levelId);
            taskCount += level.tasks.length;
          });
          if (taskCount !== block.taskCount)
            throw Error(
              `${block.title}: region sublevel count does not match.`,
            );
        });
      if (assigned.size !== w.levels.length)
        throw Error(`${w.title}: every level must belong to a lecture region.`);
    }
    if (w.courseSections?.length) {
      const assigned = new Set<string>(),
        sectionOrders = new Set<number>();
      w.courseSections
        .sort((a, b) => a.order - b.order)
        .forEach((section) => {
          claim(section.id);
          if (sectionOrders.has(section.order))
            throw Error(`${w.title}: duplicate territory order.`);
          sectionOrders.add(section.order);
          let levelCount = 0,
            taskCount = 0,
            slideCount = 0;
          section.lectureBlockIds.forEach((blockId) => {
            const block = w.lectureBlocks?.find((b) => b.id === blockId);
            if (
              !block ||
              assigned.has(blockId) ||
              block.courseSectionId !== section.id
            )
              throw Error(
                `${section.title}: each lecture must belong to exactly one matching territory.`,
              );
            assigned.add(blockId);
            levelCount += block.levelCount;
            taskCount += block.taskCount;
            slideCount += block.slideCount ?? 0;
          });
          if (
            section.lectureCount !== section.lectureBlockIds.length ||
            section.levelCount !== levelCount ||
            section.taskCount !== taskCount ||
            section.slideCount !== slideCount
          )
            throw Error(
              `${section.title}: territory counts do not match its lectures.`,
            );
        });
      if (assigned.size !== (w.lectureBlocks?.length ?? 0))
        throw Error(
          `${w.title}: every lecture region must belong to a territory.`,
        );
    } else if (w.lectureBlocks?.some((b) => b.courseSectionId)) {
      throw Error(
        `${w.title}: lecture territory references require courseSections.`,
      );
    }
    if (w.facultyBlocks?.length) {
      const assigned = new Set<string>(),
        lectureIds = new Set<string>(),
        facultyOrders = new Set<number>();
      for (const faculty of w.facultyBlocks.sort((a, b) => a.order - b.order)) {
        claim(faculty.id);
        if (facultyOrders.has(faculty.order))
          throw Error("Duplicate faculty order");
        facultyOrders.add(faculty.order);
        const sections = faculty.courseSectionIds.map((sectionId) => {
          const section = w.courseSections?.find((s) => s.id === sectionId);
          if (
            !section ||
            assigned.has(sectionId) ||
            section.facultyBlockId !== faculty.id
          )
            throw Error(
              `${faculty.title}: each territory must belong to exactly one faculty block.`,
            );
          assigned.add(sectionId);
          return section;
        });
        const members = sections.flatMap((s) => s.lectureBlockIds);
        if (
          JSON.stringify([...members].sort()) !==
          JSON.stringify([...faculty.lectureBlockIds].sort())
        )
          throw Error(
            `${faculty.title}: faculty lecture membership does not match.`,
          );
        for (const member of members) {
          if (
            lectureIds.has(member) ||
            w.lectureBlocks?.find((l) => l.id === member)?.facultyBlockId !==
              faculty.id
          )
            throw Error(`${faculty.title}: invalid faculty lecture mapping.`);
          lectureIds.add(member);
        }
        for (const key of [
          "lectureCount",
          "levelCount",
          "taskCount",
          "slideCount",
        ] as const)
          if (faculty[key] !== sections.reduce((n, s) => n + s[key], 0))
            throw Error(`${faculty.title}: faculty ${key} does not match.`);
      }
      if (
        assigned.size !== w.courseSections?.length ||
        lectureIds.size !== w.lectureBlocks?.length
      )
        throw Error(
          `${w.title}: every territory and lecture must belong to a faculty block.`,
        );
    } else if (w.courseSections?.some((s) => s.facultyBlockId)) {
      throw Error(`${w.title}: faculty references require facultyBlocks.`);
    }
    w.levels
      .sort((a, b) => a.order - b.order)
      .forEach((l) => {
        claim(l.id);
        if (orders.has(l.order))
          throw Error(`${w.title}: duplicate level order ${l.order}.`);
        orders.add(l.order);
        if (!l.tasks.some((t) => t.required))
          throw Error(`${l.title}: include at least one required task.`);
        l.prerequisiteLevelIds.forEach((p) => {
          if (!levels.has(p))
            throw Error(
              `${l.title}: unknown prerequisite level ${p}. References must belong to this world.`,
            );
        });
        graph.set(
          l.id,
          l.tasks.filter((t) => t.required).map((t) => t.id),
        );
        l.tasks.forEach((t) => {
          claim(t.id);
          t.prerequisiteTaskIds.forEach((p) => {
            if (!tasks.has(p))
              throw Error(`${t.title}: unknown prerequisite task ${p}.`);
          });
          graph.set(t.id, [
            ...t.prerequisiteTaskIds,
            ...l.prerequisiteLevelIds,
          ]);
        });
      });
    const visiting = new Set<string>(),
      visited = new Set<string>();
    const visit = (s: string) => {
      if (visiting.has(s))
        throw Error(
          `Cyclic prerequisites involving ${s}. Remove the circular dependency.`,
        );
      if (visited.has(s)) return;
      visiting.add(s);
      (graph.get(s) ?? []).forEach(visit);
      visiting.delete(s);
      visited.add(s);
    };
    graph.forEach((_, key) => visit(key));
  });
  const taskIds = new Set(
    c.worlds.flatMap((w) => w.levels.flatMap((l) => l.tasks.map((t) => t.id))),
  );
  c.initialProgress.completedTaskIds.forEach((t) => {
    if (!taskIds.has(t))
      throw Error(`Initial progress references unknown task ${t}.`);
  });
  return c;
}
export const seed = parseCurriculum({
  ...rawSeed,
  appName: "Road to 30/30",
  worlds: [
    ...rawSeed.worlds.map(
      (world) =>
        [
          neuralCurriculum,
          evolutionCurriculum,
          cognitiveCurriculum,
          reasoningCurriculum,
        ].find((source) => source.id === world.id) ?? world,
    ),
    ...(bridgingCurriculum ? [bridgingCurriculum] : []),
    ...(stimulationCurriculum ? [stimulationCurriculum] : []),
    ...(programmingCsCurriculum ? [programmingCsCurriculum] : []),
    ...(languageCurriculum ? [languageCurriculum] : []),
    ...(dementiaCurriculum ? [{
      ...dementiaCurriculum,
      order: WORLD_IDS.indexOf(campusWorldId) + 1,
    }] : []),
  ],
});
export interface Progress {
  study?:import("./study-plan").Plan;
  quizzes?: Record<string, { attempts: number; latest: number; best: number; total: number; at: string }>;
  readingScopes?: Record<string, boolean>;
  tasks: Record<string, boolean>;
  registered: Record<string, boolean>;
  exams: Record<string, ExamStatus>;
  dateOverrides: Record<string, Exam>;
}
export interface Settings {
  dockCollapsed?:boolean;
  topicPanel?: import("./panel-window").PanelBounds;
  quality: "low" | "high";
  reducedMotion: boolean;
  listMode: boolean;
}
export interface SaveData {
  research: import("./research").ResearchState;
  researchFiles?: Record<string, { name: string; data: string }>;
  version: 1;
  curriculum: Curriculum;
  source: Curriculum;
  progress: Progress;
  settings: Settings;
  savedAt: string;
}
export function isComplete(level: Level, p: Progress) {
  const house = readingHouse(level.id);
  if (house) return readingComplete(house, p);
  return level.tasks
    .filter((t) => t.required)
    .every((t) => p.tasks[t.id] === true);
}
export const countsTowardCourseProgress = (level: Level) =>
  level.resource?.kind !== "completion" && !readingHouse(level.id);
export function assignmentRouteStop(level: Level) {
  return level.resource?.kind === "completion" ? level.resource.routeStop : undefined;
}
export function academicTopicNumber(world: World, level: Level) {
  return level.order - world.levels.filter((entry) => entry.order < level.order && !countsTowardCourseProgress(entry)).length;
}
export function unmetLevel(level: Level, world: World, p: Progress): string[] {
  return level.prerequisiteLevelIds
    .filter(
      (id) =>
        !isComplete(
          world.levels.find((l) => l.id === id)!,
          p,
        ),
    )
    .map((id) => world.levels.find((l) => l.id === id)!.title);
}
export function unmetTask(task: Task, level: Level, world: World, p: Progress) {
  return [
    ...unmetLevel(level, world, p),
    ...task.prerequisiteTaskIds
      .filter((id) => !p.tasks[id])
      .map(
        (id) =>
          world.levels.flatMap((l) => l.tasks).find((t) => t.id === id)!.title,
      ),
  ];
}
export function toggleTask(
  p: Progress,
  _world: World,
  _level: Level,
  task: Task,
): Progress {
  // Prerequisite IDs remain source metadata; study access is deliberately nonlinear.
  return { ...p, tasks: { ...p.tasks, [task.id]: !p.tasks[task.id] } };
}
export function toggleStudyUnit(p: Progress, level: Level, taskIds: string[]): Progress {
  const tasks = level.tasks.filter((task) => taskIds.includes(task.id));
  return setTopicLearned(p, { ...level, tasks }, !tasks.every((task) => p.tasks[task.id]));
}
/** One atomic core-curriculum edit; research and all other saved fields are untouched. */
export function setTopicLearned(
  p: Progress,
  level: Level,
  learned: boolean,
): Progress {
  return {
    ...p,
    tasks: {
      ...p.tasks,
      ...Object.fromEntries(level.tasks.map((t) => [t.id, learned])),
    },
  };
}
/** Count required checklist items once, even when levels are grouped for display. */
export function requiredTaskProgress(levels: readonly Level[], p: Progress) {
  const taskIds = new Set<string>();
  for (const level of levels.filter(countsTowardCourseProgress))
    for (const task of level.tasks) if (task.required) taskIds.add(task.id);
  let done = 0;
  for (const id of taskIds) if (p.tasks[id] === true) done++;
  const total = taskIds.size;
  return { done, total, percent: total ? (done / total) * 100 : null };
}
export function metrics(world: World, p: Progress) {
  const certificates = world.levels
    .filter((l) => l.type === "certificate_collection")
    .flatMap((l) => l.tasks)
    .filter((t) => t.prerequisiteTaskIds.length === 0);
  const coursework = world.levels.filter(countsTowardCourseProgress);
  const levelsDone = coursework.filter((l) => isComplete(l, p)).length;
  const levelsTotal = coursework.length;
  const academic = world.progressionUnit === "topics"
    ? { done: levelsDone, total: levelsTotal, percent: levelsTotal ? (levelsDone / levelsTotal) * 100 : null }
    : requiredTaskProgress(world.levels, p);
  return {
    ...withReadingCredit(academic, readingProgress(world.id, p)),
    levelsDone,
    levelsTotal,
    certificatesDone: certificates.filter((t) => p.tasks[t.id]).length,
    certificatesTotal: certificates.length,
  };
}

export function courseCompletionLabel(world: World, percent: number | null) {
  if (percent === null) return "Syllabus pending";
  const units = (world.id === "cognitive-neuroscience" || world.id === "comparative-neuroanatomy")
    ? "core curriculum" : world.progressionUnit === "topics"
      ? "topics mastered"
      : isProgrammingWorld(world) ? "assignments & tasks"
      : world.levels.some((level) => level.studyUnits?.some((unit) => unit.taskIds.length > 1))
        ? "source entries" : "required subtopics";
  const value = Number(percent.toFixed(1));
  return `${value}% of ${units}`;
}
export function effectiveExam(world: World, p: Progress) {
  if (world.hasFinalExam === false) return null;
  const override = p.dateOverrides[world.id];
  if (!override) return world.exam;
  return {
    ...world.exam,
    ...override,
    date: override.date ?? world.exam?.date,
    registrationOpens: override.registrationOpens ?? world.exam?.registrationOpens,
    registrationCloses: override.registrationCloses ?? world.exam?.registrationCloses,
  };
}
export function romeToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function daysUntil(date: string, now = new Date()) {
  return Math.round(
    (Date.parse(date + "T12:00:00Z") -
      Date.parse(romeToday(now) + "T12:00:00Z")) /
      86400000,
  );
}
export function countdown(date: string, now = new Date()) {
  const n = daysUntil(date, now);
  return n === 0
    ? "Today"
    : n < 0
      ? `${-n} day${n === -1 ? "" : "s"} ago`
      : `${n} day${n === 1 ? "" : "s"} to go`;
}
export function registrationState(
  exam: Exam,
  registered: boolean,
  now = new Date(),
) {
  const today = romeToday(now);
  if (registered) return "Marked registered";
  const { registrationOpens: opens, registrationCloses: closes } = exam;
  if (opens && today < opens) return "Not yet open";
  if (closes && today > closes) return "Closed";
  if (closes && today === closes) return "Closes today";
  return opens ? "Open" : null;
}
export function formatDate(date: string, year = false) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "Europe/Rome",
  }).format(new Date(date + "T12:00:00Z"));
}
export function readableError(e: unknown) {
  return e instanceof z.ZodError
    ? e.issues
        .map((i) => `${i.path.join(".") || "Data"}: ${i.message}`)
        .join("\n")
    : e instanceof Error
      ? e.message
      : String(e);
}
