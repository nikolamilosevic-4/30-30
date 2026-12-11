import {
  distance,
  hashText,
  terrainHeight,
  topicEntrance,
  courtyardPaths,
  type Point3,
  type WorldLayout,
  type WorldPath,
} from "./world-layout";
import type { World } from "./domain";
import type { ResearchCatalog } from "./research";
export interface ResearchOutpostSite {
  cognitiveMotif?: number;
  accent?: string;
  id: string;
  worldId: string;
  lectureId: string;
  title: string;
  regionIndex: number;
  center: Point3;
  position: Point3;
  rotation: number;
  architecture: number;
  connectionId: string;
}
// Branches enrich the route graph without moving or replacing any core checkpoint.
export function withResearchOutposts(
  base: WorldLayout,
  world: World,
  catalog: ResearchCatalog,
): WorldLayout {
  const outposts: ResearchOutpostSite[] = [],
    branches: WorldPath[] = [],
    bounds = { ...base.bounds };
  for (const lecture of catalog.lectureBlocks.filter(
    (l) => l.worldId === world.id && l.outpostId,
  )) {
    const region = base.regions.find((r) => r.id === lecture.lectureBlockId);
    if (!region?.checkpoints.length) continue;
    let best: Point3 = [0, 0, 0],
      score = -Infinity;
    for (let i = 0; i < 48; i++) {
      const angle =
        (i * Math.PI) / 24 + (hashText(lecture.lectureBlockId) % 100) / 100;
      const radius = region.radius + 40;
      const p: Point3 = [
        region.center[0] + Math.cos(angle) * radius,
        region.center[1] + region.biome.relief + 5,
        region.center[2] + Math.sin(angle) * radius,
      ];
      const clearance = Math.min(
        ...base.regions
          .filter((r) => r.id !== region.id)
          .map(
            (r) =>
              Math.hypot(p[0] - r.center[0], p[2] - r.center[2]) - r.radius,
          ),
        ...outposts.map((o) => distance(p, o.center) - 24),
        distance(p, base.gate) - 30,
        ...base.checkpoints.map((cp) => distance(p, cp.position) - 20),
      );
      const near = Math.min(
        ...region.checkpoints.map((cp) => distance(p, cp.position)),
      );
      const candidate = Math.min(clearance, 70) - near * 0.06;
      if (candidate > score) {
        score = candidate;
        best = p;
      }
    }
    const cp = [...region.checkpoints].sort(
      (a, b) => distance(a.position, best) - distance(b.position, best),
    )[0];
    const rotation = Math.atan2(
      cp.position[0] - best[0],
      cp.position[2] - best[2],
    );
    const position: Point3 = [
      best[0] + Math.sin(rotation) * 12,
      best[1] + 0.15,
      best[2] + Math.cos(rotation) * 12,
    ];
    const points: Point3[] = Array.from({ length: 25 }, (_, i) => {
      const start = topicEntrance(cp);
      const t = i / 24,
        x =
          start[0] +
          (position[0] - start[0]) * t +
          Math.sin(Math.PI * t) * Math.cos(rotation) * 6,
        z =
          start[2] +
          (position[2] - start[2]) * t -
          Math.sin(Math.PI * t) * Math.sin(rotation) * 6;
      const y =
        cp.position[1] +
        (position[1] - cp.position[1]) * t +
        Math.sin(Math.PI * t) * 4;
      return [
        x,
        i === 0
          ? cp.position[1]
          : i === 24
            ? position[1]
            : Math.max(y, terrainHeight(region, x, z) + 0.8),
        z,
      ];
    });
    points[0] = topicEntrance(cp);
    points[points.length - 1] = [...position];
    outposts.push({
      cognitiveMotif: region.biome.cognitiveMotif,
      accent: region.biome.accent,
      id: lecture.outpostId!,
      worldId: world.id,
      lectureId: lecture.lectureBlockId,
      title: lecture.title,
      regionIndex: region.index,
      center: best,
      position,
      rotation,
      architecture:
        region.biome.cognitiveMotif === undefined
          ? outposts.length % 4
          : [0, 2, 1, 0, 2, 3][region.biome.cognitiveMotif % 6],
      connectionId: cp.id,
    });
    branches.push({
      id: lecture.outpostId! + "-approach",
      from: cp.id,
      to: lecture.outpostId!,
      regionIndex: region.index,
      kind: "bridge",
      points,
    });
    bounds.minX = Math.min(bounds.minX, best[0] - 22);
    bounds.maxX = Math.max(bounds.maxX, best[0] + 22);
    bounds.minZ = Math.min(bounds.minZ, best[2] - 22);
    bounds.maxZ = Math.max(bounds.maxZ, best[2] + 22);
  }
  const territories = base.territories.map((t) => {
    const b = { ...t.bounds };
    for (const o of outposts.filter((o) =>
      t.regionIndices.includes(o.regionIndex),
    )) {
      b.minX = Math.min(b.minX, o.center[0] - 22);
      b.maxX = Math.max(b.maxX, o.center[0] + 22);
      b.minZ = Math.min(b.minZ, o.center[2] - 22);
      b.maxZ = Math.max(b.maxZ, o.center[2] + 22);
    }
    return { ...t, bounds: b };
  });
  return {
    ...base,
    territories,
    faculties: base.faculties.map((f) => ({
      ...f,
      bounds: {
        minX: Math.min(
          f.bounds.minX,
          ...outposts
            .filter((o) => f.regionIndices.includes(o.regionIndex))
            .map((o) => o.center[0] - 22),
        ),
        maxX: Math.max(
          f.bounds.maxX,
          ...outposts
            .filter((o) => f.regionIndices.includes(o.regionIndex))
            .map((o) => o.center[0] + 22),
        ),
        minZ: Math.min(
          f.bounds.minZ,
          ...outposts
            .filter((o) => f.regionIndices.includes(o.regionIndex))
            .map((o) => o.center[2] - 22),
        ),
        maxZ: Math.max(
          f.bounds.maxZ,
          ...outposts
            .filter((o) => f.regionIndices.includes(o.regionIndex))
            .map((o) => o.center[2] + 22),
        ),
      },
    })),
    bounds,
    outposts,
    paths: [
      ...base.paths,
      ...courtyardPaths(branches, base.checkpoints, base.regions),
    ],
  };
}
