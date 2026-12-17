import type { Progress } from "./domain";

export type Difficulty = "Easy" | "Medium" | "Difficult";
export type Page = {
  id: string;
  page: number;
  label?: string;
  relative?: number;
  hidden?: boolean;
  media?: boolean;
  animation?: boolean;
  excerpt?: string;
};
export type Source = {
  id: string;
  name: string;
  sha256: string;
  count: number;
  format: string;
  role: string;
  pageLabels?: Record<number, string>;
  links?: { page: number; host: string; url: string }[];
  error?: string;
};
export type Concept = { title: string; text: string; pages: number[] };
export type Work = {
  canonical?: string;
  id: string;
  title: string;
  kind: string;
  status: "required" | "optional" | "unknown" | "cited";
  summary?: string;
  doi?: string;
  scope?: string;
  reading?: string;
  reason?: string;
  slides: number[];
  pages?: number[];
  authors?: string;
  year?: string;
  cards?: string[];
  identity?: string;
  authority?: string;
  printedIdentifier?: string;
  occurrences: {
    id: string;
    page: number;
    text: string;
    context: string;
    method: string;
    sourceId: string;
    sourcePage: number;
    taskIds: string[];
    levelIds: string[];
    contextOnly?: boolean;
    alternate?: boolean;
    indexedText?: string;
    evidence?: { id: string; method: string; text: string }[];
  }[];
};
export type Question = {
  id: string;
  level: Difficulty;
  objective: string;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
  pages: number[];
  figures?: number[];
};
export type Lesson = {
  id: string;
  title: string;
  version: string;
  sources: Source[];
  sequence: Page[];
  fileLabels?: Record<number, string>;
  topics: Record<string, Concept>;
  tasks: Record<string, Concept>;
  works: Work[];
  quiz: Question[];
  gap?: string;
  alternates?: Record<string, Page[]>;
  limitations?: { sourceId: string; pages: number[]; note: string }[];
};
export function recordAttempt(
  p: Progress,
  key: string,
  latest: number,
  total: number,
): Progress {
  const prior = p.quizzes?.[key];
  return {
    ...p,
    quizzes: {
      ...p.quizzes,
      [key]: {
        attempts: (prior?.attempts ?? 0) + 1,
        latest,
        total,
        best: Math.max(prior?.best ?? 0, latest),
        at: new Date().toISOString(),
      },
    },
  };
}
export function questionSet(
  lesson: Lesson,
  level: Difficulty,
  attempt: number,
) {
  const all = lesson.quiz.filter((q) => q.level === level);
  return Array.from({ length: Math.min(all.length, 5) }, (_, i) => {
    const question = all[(attempt * 5 + i) % all.length];
    const choices = question.options.map((_, j) => j);
    for (let j = choices.length - 1; j > 0; j--) {
      const k = Math.floor(Math.random() * (j + 1));
      [choices[j], choices[k]] = [choices[k], choices[j]];
    }
    return { question, choices };
  });
}
export const uniquePages = (numbers: number[]) =>
  [...new Set(numbers)].sort((a, b) => a - b);
// Labels are presentation only. Never collapse the pages sent to the viewer:
// several reveals can have one printed label, or one handout can contain two.
export function slideReference(pages: Page[], format: string) {
  if (!pages.length) return "";
  const pdf = format === "pdf" && pages.some((p) => !p.label);
  const labels = [
    ...new Set(
      pages.flatMap((p) => {
        const raw = pdf ? String(p.page) : String(p.label ?? p.page);
        const range = /^(\d+)[–-](\d+)$/.exec(raw);
        return range && +range[2] >= +range[1] && +range[2] - +range[1] < 100
          ? Array.from({ length: +range[2] - +range[1] + 1 }, (_, i) =>
              String(+range[1] + i),
            )
          : [raw];
      }),
    ),
  ];
  const spans: string[] = [];
  const consecutive = (a: string, b: string) => {
    if (/^\d+$/.test(a) && /^\d+$/.test(b)) return +b === +a + 1;
    return (
      /^\d+[a-z]$/i.test(a) &&
      b.slice(0, -1) === a.slice(0, -1) &&
      b.charCodeAt(b.length - 1) === a.charCodeAt(a.length - 1) + 1
    );
  };
  for (let i = 0; i < labels.length; i++) {
    const start = labels[i];
    while (i + 1 < labels.length && consecutive(labels[i], labels[i + 1])) i++;
    spans.push(start === labels[i] ? start : start + "–" + labels[i]);
  }
  return (
    (pdf ? "PDF page" : "Slide") +
    (labels.length === 1 ? " " : "s ") +
    spans.join(", ")
  );
}
export function selectedPages(
  lesson: Lesson,
  items: string[],
  additionalSlides: number[] = [],
) {
  return uniquePages(
    items
      .flatMap((id) => (lesson.tasks[id] ?? lesson.topics[id])?.pages ?? [])
      .concat(
        lesson.sequence.flatMap((p, i) =>
          additionalSlides.includes(p.page) ? [i + 1] : [],
        ),
      ),
  )
    .map((n) => lesson.sequence[n - 1])
    .filter(Boolean);
}
export function sourceURL(s: Source, page?: number) {
  return (
    "/__study/" +
    (page ? "page/" + s.id + "/" + page : "source/" + s.id) +
    "?v=" +
    s.sha256
  );
}
