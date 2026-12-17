export const tracks = ["programming", "programming-cs"] as const;
export type Track = (typeof tracks)[number];
export interface Standing {
  id: string;
  name: string;
  avatar_id: string;
  score: number | null;
}
export function sharedScore(
  ids: string[],
  saved: Track | null | undefined,
  percent: (id: string) => number | null,
) {
  const result = (id: string) => ids.includes(id) ? percent(id) : null;
  const fbn = result("programming") ?? 0;
  const cs = result("programming-cs") ?? 0;
  const programming = fbn > 0 && cs > 0 && saved === "programming"
    ? fbn
    : fbn > 0 && cs > 0 && saved === "programming-cs"
      ? cs
      : Math.max(fbn, cs);
  const scores = [result("neural-foundations"), result("cognitive-neuroscience"), programming];
  if (
    !scores.every(
      (x): x is number =>
        x !== null && Number.isFinite(x) && x >= 0 && x <= 100,
    )
  )
    return null;
  return scores.every((x) => x === 100)
    ? 100
    : Math.min(
        99.9,
        Math.round((scores.reduce((a, b) => a + b, 0) / 3 + 1e-10) * 10) / 10,
      );
}
export function standings(rows: Standing[]) {
  let previous: number | null = null,
    rank = 0;
  return [...rows]
    .sort(
      (a, b) =>
        (b.score ?? -1) - (a.score ?? -1) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    )
    .map((row, i) => {
      if (row.score !== previous) rank = i + 1;
      previous = row.score;
      return { ...row, rank: row.score === null ? null : rank };
    });
}
