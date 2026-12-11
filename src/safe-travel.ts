import type { AvatarEnvelope, MotionSurface } from "./motion-surface";
import { prepareWalk, sampleWalk } from "./walking";
import { distance, type Point3 } from "./world-layout";
import { smoothStep } from "./flight";

const planar = (a: Point3, b: Point3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const WALK_SPEED = 14;
export const BRIDGE_MULTIPLIER = 2.5;
export function walkingSpeed(current: number, bridge: boolean, dt: number) {
  return (
    current +
    (WALK_SPEED * (bridge ? BRIDGE_MULTIPLIER : 1) - current) *
      (1 - Math.exp(-dt * 4))
  );
}
function dense(points: Point3[]) {
  const out: Point3[] = [];
  points.forEach((b, i) => {
    if (!i) {
      out.push([...b]);
      return;
    }
    const a = points[i - 1],
      n = Math.max(1, Math.ceil(planar(a, b) / 0.8));
    for (let j = 1; j <= n; j++)
      out.push(a.map((v, k) => v + ((b[k] - v) * j) / n) as Point3);
  });
  return out;
}
/** Local A* around tall geometry. Never substitute an unchecked straight segment. */
function detour(
  from: Point3,
  to: Point3,
  surface: MotionSurface,
  avatar: AvatarEnvelope,
): Point3[] | null {
  from = [
    from[0],
    surface.sample(from[0], from[2], avatar.radius + 0.45).ground +
      avatar.footOffset,
    from[2],
  ];
  to = [
    to[0],
    surface.sample(to[0], to[2], avatar.radius + 0.45).ground +
      avatar.footOffset,
    to[2],
  ];
  const step = 1.4,
    margin = 20;
  const minX = Math.min(from[0], to[0]) - margin,
    minZ = Math.min(from[2], to[2]) - margin;
  const maxX = Math.max(from[0], to[0]) + margin,
    maxZ = Math.max(from[2], to[2]) + margin;
  type Node = {
    x: number;
    z: number;
    p: Point3;
    cost: number;
    score: number;
    parent?: Node;
  };
  const key = (x: number, z: number) => `${x},${z}`;
  const start: Node = { x: 0, z: 0, p: from, cost: 0, score: planar(from, to) };
  const open = [start],
    costs = new Map<string, number>([[key(0, 0), 0]]);
  const passable = (x: number, z: number) => {
    const s = surface.sample(x, z, avatar.radius + 0.45);
    return Number.isFinite(s.ground) && s.obstacle < 2.6 ? s : null;
  };
  const clearEdge = (a: Point3, b: Point3) => {
    const steps = Math.max(1, Math.ceil(planar(a, b) / 0.25));
    for (let i = 1; i <= steps; i++)
      if (
        !passable(
          a[0] + ((b[0] - a[0]) * i) / steps,
          a[2] + ((b[2] - a[2]) * i) / steps,
        )
      )
        return false;
    return true;
  };
  let visits = 0;
  while (open.length && visits++ < 5000) {
    open.sort((a, b) => b.score - a.score);
    const node = open.pop()!;
    if (node.cost > costs.get(key(node.x, node.z))!) continue;
    if (planar(node.p, to) < step * 1.5 && clearEdge(node.p, to)) {
      const chain = [to];
      let cursor: Node | undefined = node;
      while (cursor) {
        chain.unshift(cursor.p);
        cursor = cursor.parent;
      }
      return dense(chain);
    }
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const x = node.x + dx,
          z = node.z + dz,
          xx = from[0] + x * step,
          zz = from[2] + z * step;
        if (xx < minX || xx > maxX || zz < minZ || zz > maxZ) continue;
        const s = passable(xx, zz);
        if (!s || !clearEdge(node.p, [xx, 0, zz])) continue;
        const p: Point3 = [xx, s.ground + avatar.footOffset, zz],
          grade = Math.abs(p[1] - node.p[1]) / (step * Math.hypot(dx, dz));
        if (grade > 2.2) continue;
        const cost = node.cost + distance(node.p, p) + grade * 2;
        if (cost >= (costs.get(key(x, z)) ?? Infinity)) continue;
        costs.set(key(x, z), cost);
        open.push({ x, z, p, cost, score: cost + planar(p, to), parent: node });
      }
  }
  return null;
}
export type SafeWalk = ReturnType<typeof prepareWalk> & {
  jumps: { start: number; end: number; height: number }[];
  bridges: boolean[];
  surface: MotionSurface;
  avatar: AvatarEnvelope;
};
export function planSafeWalk(
  route: Point3[],
  to: Point3,
  surface: MotionSurface,
  avatar: AvatarEnvelope,
): SafeWalk | null {
  if (!route.length) return null;
  let points = dense([...route.slice(0, -1), to]);
  const blocked = (p: Point3) => {
    const s = surface.sample(p[0], p[2], avatar.radius + 0.45);
    return !Number.isFinite(s.ground) || s.obstacle >= 2.6;
  };
  let detours = 0;
  for (let i = 1; i < points.length - 1; i++) {
    if (!blocked(points[i])) continue;
    // Future imported scenery must never trap the synchronous planner in
    // repeated attempts around an impassable corridor.
    if (++detours > 24) return null;
    const first = Math.max(0, i - 6);
    let last = i + 1;
    while (last < points.length - 1 && (blocked(points[last]) || last < i + 3))
      last++;
    last = Math.min(points.length - 1, last + 5);
    if (blocked(points[last])) return null;
    const alternative = detour(points[first], points[last], surface, avatar);
    if (!alternative) return null;
    points = [
      ...points.slice(0, first),
      ...alternative,
      ...points.slice(last + 1),
    ];
    i = first + alternative.length - 1;
  }
  const obstacles: number[] = [];
  points = points.map((p, i) => {
    const s = surface.sample(p[0], p[2], avatar.radius + 0.45);
    const height = s.obstacle > 0.7 ? s.obstacle : 0;
    obstacles.push(height);
    if (i === 0) return route[0];
    if (i === points.length - 1) return to;
    return [p[0], (height ? s.ground : s.top) + avatar.footOffset, p[2]];
  });
  const base = prepareWalk(points),
    jumps: SafeWalk["jumps"] = [];
  for (let i = 1; i < points.length - 1; i++) {
    if (!obstacles[i]) continue;
    const first = i;
    let height = obstacles[i];
    while (i + 1 < points.length - 1 && obstacles[i + 1])
      height = Math.max(height, obstacles[++i]);
    const start = Math.max(0, base.lengths[first] - 4.5),
      end = Math.min(base.total, base.lengths[i] + 4.5);
    const previous = jumps.at(-1);
    if (previous && start < previous.end) {
      previous.end = end;
      previous.height = Math.max(previous.height, height + 1.3);
    } else jumps.push({ start, end, height: height + 1.3 });
  }
  return {
    ...base,
    jumps,
    surface,
    avatar,
    bridges: points.map((p) => {
      const r = surface.road(p[0], p[2]);
      return r.bridge && r.distance < 2;
    }),
  };
}
export function sampleSafeWalk(walk: SafeWalk, traveled: number) {
  const p = sampleWalk(walk, traveled);
  const jump = walk.jumps.find((j) => traveled > j.start && traveled < j.end);
  if (jump) {
    // Broad, smooth apex clears the full prop footprint; gentle takeoff and landing.
    p[1] +=
      jump.height *
      smoothStep((traveled - jump.start) / 3.2) *
      smoothStep((jump.end - traveled) / 3.2);
  }
  // Interpolation can otherwise cut into a terrain ridge between route samples.
  // Keep the entire figure above the rendered surface, including during landing.
  const floor = walk.surface.sample(p[0], p[2], walk.avatar.radius).top;
  if (Number.isFinite(floor))
    p[1] = Math.max(p[1], floor + walk.avatar.footOffset);
  let i = walk.lengths.findIndex((n) => n >= traveled);
  if (i < 0) i = walk.lengths.length - 1;
  return { position: p, jumping: !!jump, bridge: walk.bridges[i] };
}
