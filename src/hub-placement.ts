import {
  levelCourts,
  surfaceRadius,
  terrainHeight,
  topicEntrance,
  type Point3,
  type RegionTerrain,
  type WorldLayout,
  type WorldPath,
  type WorldCheckpoint,
} from "./world-layout";
import type { ResearchOutpostSite } from "./research-layout";

const planar = (a: Point3, b: Point3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const edge = (r: RegionTerrain, p: Point3) =>
  planar(r.center, p) -
  surfaceRadius(r, Math.atan2(p[2] - r.center[2], p[0] - r.center[0]));
const ease = (t: number) => t * t * (3 - 2 * t);
const apron = 12;
const deckRadius = 19.8; // foundation and clearance for the explorer
const grade = 0.42;
type Placement = {
  index: number;
  rotation: number;
  center: Point3;
  position: Point3;
  shift: Point3;
};

// The plaza lies on the through road. Its building stands beside the road,
// facing the plaza. Try either bank near the edge of the departing field.
// Short stretches before the exam may need a gentle dogleg to fit both sites.
function plaza(
  layout: WorldLayout,
  region: RegionTerrain,
  points: Point3[],
  others: ResearchOutpostSite[],
  crossings: WorldPath[],
) {
  let best: Placement | undefined,
    cost = Infinity;
  const last = points.length - 1;
  const span = points.reduce(
    (d, p, i) => (i ? d + planar(p, points[i - 1]) : 0),
    0,
  );
  let walked = 0;
  for (let i = 1; i < last; i++) {
    const p = points[i],
      a = points[i - 1],
      b = points[i + 1];
    walked += planar(p, a);
    if (
      walked < Math.min(20, span * 0.35) ||
      span - walked < Math.min(20, span * 0.35)
    )
      continue;
    const radial = edge(region, p);
    if (radial > 58 && best && cost < 100) break;
    const len = planar(a, b) || 1;
    for (const sign of [-1, 1]) {
      const nx = (sign * (b[2] - a[2])) / len,
        nz = (sign * (a[0] - b[0])) / len;
      for (const bend of [0, 5, 10, 16, 22, 28, 34, 41]) {
        const position: Point3 = [p[0] + nx * bend, p[1], p[2] + nz * bend];
        const center: Point3 = [
          position[0] + nx * apron,
          position[1] - 0.15,
          position[2] + nz * apron,
        ];
        const dist = edge(region, center);
        let score =
          Math.abs(radial - 10) +
          0.9 * Math.abs(dist - 19) +
          bend * 1.35 +
          walked * 0.035;
        if (score >= cost) continue;
        // Reserve a full platform for the building, the exam and other hubs.
        const crowd = (shortfall: number) => Math.max(0, shortfall) ** 2;
        score += 8 * crowd(13 - dist);
        // A tall plaza needs a longer run-up before its level deck. This is
        // especially important at the last switchback below the summit.
        const height = Math.max(
          position[1],
          levelCourts(
            region,
            position[0],
            position[2],
            terrainHeight(region, position[0], position[2]),
          ) + 1.25,
        );
        for (const endpoint of [points[0], points[last]])
          score +=
            8 *
            crowd(
              deckRadius +
                Math.max(0, height - endpoint[1]) / grade -
                planar(endpoint, center),
            );
        if (layout.gate) score += 25 * crowd(41 - planar(center, layout.gate));
        for (const s of others)
          score += 30 * crowd(42 - planar(center, s.center));
        for (const r of layout.regions)
          if (r !== region) score += 6 * crowd(20 - edge(r, center));
        if (score >= cost) continue;
        for (const cp of layout.checkpoints) {
          score += 30 * crowd(27 - planar(center, cp.position));
          if (score >= cost) break;
        }
        // A nearby field can have an almost parallel incoming bridge.
        // Keep its traffic out of the building and apron as well.
        if (score < cost)
          for (const path of crossings) {
            if (path.points === points) continue;
            let d = Infinity;
            for (let k = 0; k < path.points.length; k += 3) {
              const q = path.points[k];
              if (
                Math.abs(q[0] - center[0]) < 25 &&
                Math.abs(q[2] - center[2]) < 25
              )
                d = Math.min(d, planar(center, q));
            }
            score += 30 * crowd(21 - d);
            if (score >= cost) break;
          }
        if (score >= cost) continue;
        cost = score;
        best = {
          index: i,
          rotation: Math.atan2(-nx, -nz),
          center,
          position,
          shift: [nx * bend, 0, nz * bend],
        };
      }
    }
  }
  if (!best) throw new Error("Missing exit landing for " + region.id);
  return best;
}

// A terminal field can have research without a bridge or final exam.
function terminalRoad(region: RegionTerrain, cp: WorldCheckpoint) {
  const a = topicEntrance(cp),
    dx = a[0] - region.center[0],
    dz = a[2] - region.center[2];
  const angle = Math.atan2(dz, dx),
    r = surfaceRadius(region, angle) + 34;
  const length = r - Math.hypot(dx, dz);
  const n = Math.max(16, Math.ceil(length / 1.4));
  return Array.from({ length: n + 1 }, (_, i): Point3 => [
    a[0] + (Math.cos(angle) * length * i) / n,
    a[1],
    a[2] + (Math.sin(angle) * length * i) / n,
  ]);
}

export function placeHub(
  layout: WorldLayout,
  region: RegionTerrain,
  cp: WorldCheckpoint,
  crossing: WorldPath | undefined,
  others: ResearchOutpostSite[],
  crossings: WorldPath[],
) {
  const points = crossing?.points ?? terminalRoad(region, cp);
  const site = plaza(layout, region, points, others, crossings);
  const { index, shift, center, position } = site;
  const lip = levelCourts(
    region,
    position[0],
    position[2],
    terrainHeight(region, position[0], position[2]),
  );
  // A small raised terrace follows the local terrain, including the snow line.
  position[1] = Math.max(position[1], lip + 1.25);
  center[1] = position[1] - 0.15;
  const adjusted = points.map((p, i): Point3 => {
    if (!i || i === points.length - 1) return [...p];
    if (i === index) return [...position];
    const blend = ease(
      i < index
        ? i / index
        : Math.max(
            0,
            1 - (i - index) / Math.min(55, points.length - 1 - index),
          ),
    );
    const x = p[0] + shift[0] * blend,
      z = p[2] + shift[2] * blend;
    const y = levelCourts(region, x, z, terrainHeight(region, x, z)) + 0.65;
    if (i < index) {
      const t = ease(Math.max(0, 1 - planar([x, 0, z], position) / 20));
      return [x, y + (Math.max(y, position[1]) - y) * t, z];
    }
    const deck = p[1] + (position[1] - points[index][1]) * blend;
    return [x, edge(region, [x, 0, z]) < 2 ? Math.max(y, deck) : deck, z];
  });
  return {
    center,
    position,
    rotation: site.rotation,
    approach: adjusted.slice(0, index + 1),
    exit: adjusted.slice(index),
  };
}

// The whole circular plaza is solid. Bring the approach and departure up
// to deck level before reaching the rim, including room for the avatar.
export function gradeLanding(path: WorldPath, center: Point3) {
  const deck = path.hubApproach ? path.points.at(-1)! : path.points[0];
  const points = path.points.map((p, i): Point3 => [
    p[0],
    i && i < path.points.length - 1 && planar(p, center) < deckRadius
      ? Math.max(p[1], deck[1])
      : p[1],
    p[2],
  ]);
  for (const s of [-1, 1]) {
    for (
      let i = s > 0 ? 1 : points.length - 2;
      i > 0 && i < points.length - 1;
      i += s
    ) {
      const prev = points[i - s],
        p = points[i];
      p[1] = Math.max(p[1], prev[1] - grade * planar(p, prev));
    }
  }
  return { ...path, points };
}
