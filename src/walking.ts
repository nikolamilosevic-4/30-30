import {
  distance,
  routeBetween,
  topicEntrance,
  type Point3,
  type WorldLayout,
} from "./world-layout";

export type TravelKind = "fly" | "walk" | "side";
export type WalkDirection = "forward" | "back" | "left" | "right";
export type WalkStep = { from: string; to: string; direction: WalkDirection };
const bindings = new Map<string, WalkDirection>([
  ["arrowup", "forward"],
  ["arrowdown", "back"],
  ["arrowleft", "left"],
  ["arrowright", "right"],
  ["w", "forward"],
  ["s", "back"],
  ["a", "left"],
  ["d", "right"],
]);
export const walkDirection = (key: string) => bindings.get(key.toLowerCase());
const opposite: Record<WalkDirection, WalkDirection> = {
  forward: "back",
  back: "forward",
  left: "right",
  right: "left",
};

/** Navigation stops include lecture hubs but never add them to the syllabus. */
export function walkingStops(layout: WorldLayout, allowExam: boolean) {
  const stops = layout.regions.flatMap((r) => {
    const destinations = r.checkpoints.map((c) => ({
      id: c.id,
      point: topicEntrance(c),
      region: r.index,
    }));
    const hub = layout.outposts?.find((o) => o.regionIndex === r.index);
    if (hub)
      destinations.push({ id: hub.id, point: hub.position, region: r.index });
    return destinations;
  });
  if (allowExam && layout.gate && !layout.examTopicId)
    stops.push({
      id: "$exam",
      point: layout.gate,
      region: layout.regions.length - 1,
    });
  return stops;
}

// Up/down follow the course. Left/right follow the screen's horizontal axis,
// including after orbiting. Prefer connected neighbours, then nearby side
// destinations in this field. Never skip to a distant, unrelated island.
export function directionalStep(
  stops: ReturnType<typeof walkingStops>,
  current: string,
  direction: WalkDirection,
  right: Point3,
  pending: WalkStep | null,
  position?: Point3,
  flightOrigin?: string,
): WalkStep | null {
  // A click can be several lessons away. Turn back to the takeoff point
  // immediately instead of picking a neighbour of the distant target.
  if (!pending && flightOrigin && current !== flightOrigin) {
    const origin = stops.findIndex((s) => s.id === flightOrigin);
    const target = stops.findIndex((s) => s.id === current);
    if (origin >= 0 && target >= 0) {
      const heading = target > origin ? "forward" : "back";
      if (heading === direction) {
        const next = stops[origin + (heading === "forward" ? 1 : -1)];
        return { from: flightOrigin, to: next.id, direction };
      }
      pending = { from: flightOrigin, to: current, direction: heading };
    }
  }
  const returnTrip = pending
    ? { from: pending.to, to: pending.from, direction }
    : null;
  if (pending) {
    if (pending.direction === direction) return null; // a held key continues on arrival
    if (opposite[pending.direction] === direction) return returnTrip;
  }
  const from = pending?.from ?? current;
  const index = stops.findIndex((s) => s.id === from);
  if (index < 0) return null;
  const here = stops[index];
  if (direction === "forward" || direction === "back") {
    const next = stops[index + (direction === "forward" ? 1 : -1)];
    return next ? { from, to: next.id, direction } : returnTrip;
  }
  const origin = position ?? here.point;
  let score = Infinity,
    to = "";
  for (const [i, s] of stops.entries()) {
    const adjacent = Math.abs(i - index) === 1;
    if ((!adjacent && s.region !== here.region) || (s.id === from && !pending))
      continue;
    const x = s.point[0] - origin[0],
      z = s.point[2] - origin[2];
    const lateral =
      (x * right[0] + z * right[2]) * (direction === "left" ? -1 : 1);
    if (lateral < 0.1) continue;
    const span = Math.hypot(x, z);
    const cost = span * (adjacent ? 0.73 : 1) * (1 + 2 * (1 - lateral / span));
    if (cost < score) {
      score = cost;
      to = s.id;
    }
  }
  // At a boundary a change of heading must still cancel the old command.
  return to && to !== from ? { from, to, direction } : returnTrip;
}
/** Editing, native selectors and unrelated dialogs keep their normal arrow behavior. */
export function blocksWorldKeys(target: EventTarget | null) {
  return (
    target instanceof Element &&
    !!target.closest(
      'input,textarea,select,summary,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="listbox"],[role="menu"],[role="slider"],[role="tablist"],[data-no-world-keys]',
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
  const destination = cp
    ? topicEntrance(cp)
    : (layout.outposts?.find((o) => o.id === to)?.position ??
      (to === "$exam" ? layout.gate : undefined));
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
