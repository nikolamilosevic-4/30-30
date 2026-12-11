import {
  distance,
  routeBetween,
  topicEntrance,
  type Point3,
  type WorldLayout,
} from "./world-layout";

export type TravelKind = "fly" | "walk";
/** Editing, native selectors and unrelated dialogs keep their normal arrow behavior. */
export function blocksWorldKeys(target: EventTarget | null) {
  return (
    target instanceof Element &&
    !!target.closest(
      'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="listbox"],[data-no-world-keys]',
    )
  );
}
export function adjacentTopic(
  ids: string[],
  current: string | null,
  direction: 1 | -1,
) {
  const index = current ? ids.indexOf(current) : -1;
  if (index < 0) return ids[0] ?? null;
  return ids[index + direction] ?? null;
}
const mix = (a: Point3, b: Point3, t: number): Point3 =>
  a.map((v, i) => v + (b[i] - v) * t) as Point3;
const length = (points: Point3[]) =>
  points.reduce((n, p, i) => n + (i ? distance(points[i - 1], p) : 0), 0);

/** Join the nearest exact road segment, then take the shortest connected route.
 * Retargeting starts at the current position; it never queues obsolete trips.
 */
export function walkingRoute(
  layout: WorldLayout,
  position: Point3,
  to: string,
): Point3[] {
  let best: {
    path: WorldLayout["paths"][number];
    index: number;
    point: Point3;
    distance: number;
  } | null = null;
  for (const path of layout.paths)
    for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1],
        b = path.points[i];
      const delta = b.map((v, j) => v - a[j]);
      const t = Math.max(
        0,
        Math.min(
          1,
          delta.reduce((n, v, j) => n + (position[j] - a[j]) * v, 0) /
            (delta.reduce((n, v) => n + v * v, 0) || 1),
        ),
      );
      const point = mix(a, b, t),
        d = distance(point, position);
      if (!best || d < best.distance)
        best = { path, index: i, point, distance: d };
    }
  if (!best) return [];
  const { path, index, point } = best;
  const routes = [
    [
      position,
      point,
      ...path.points.slice(0, index).reverse(),
      ...routeBetween(layout, path.from, to),
    ],
    [
      position,
      point,
      ...path.points.slice(index),
      ...routeBetween(layout, path.to, to),
    ],
  ];
  const cp = layout.checkpoints.find((c) => c.id === to);
  const destination = cp ? topicEntrance(cp) : layout.outposts?.find(o => o.id === to)?.position ?? (to === "$exam" ? layout.gate : undefined);
  if (!destination) return [];
  const valid = routes.filter((r) => distance(r.at(-1)!, destination) < 0.1);
  const route = valid.sort((a, b) => length(a) - length(b))[0] ?? [];
  return route.filter((p, i) => !i || distance(p, route[i - 1]) > 0.001);
}
export function prepareWalk(points: Point3[]) {
  const lengths = [0];
  points
    .slice(1)
    .forEach((p, i) => lengths.push(lengths[i] + distance(points[i], p)));
  return { points, lengths, total: lengths.at(-1) ?? 0 };
}
export function sampleWalk(
  walk: ReturnType<typeof prepareWalk>,
  traveled: number,
): Point3 {
  if (!walk.points.length) return [0, 0, 0];
  const d = Math.max(0, Math.min(walk.total, traveled));
  let i = 1;
  while (i < walk.lengths.length - 1 && walk.lengths[i] < d) i++;
  if (i >= walk.points.length) return [...walk.points[0]];
  return mix(
    walk.points[i - 1],
    walk.points[i],
    (d - walk.lengths[i - 1]) / (walk.lengths[i] - walk.lengths[i - 1] || 1),
  );
}
