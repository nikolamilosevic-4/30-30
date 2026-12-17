import {
  courtyardPaths,
  type Point3,
  type WorldLayout,
  type WorldPath,
} from "./world-layout";
import type { World } from "./domain";
import { gradeLanding, placeHub } from "./hub-placement";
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
// Preserve the course graph except where a mapped lesson's exit is split.
// Archived/general sources remain in the journal and never generate extra stops.
export function withResearchOutposts(
  base: WorldLayout,
  world: World,
  catalog: ResearchCatalog,
): WorldLayout {
  const outposts: ResearchOutpostSite[] = [],
    bounds = { ...base.bounds };
  const replaced = new Map<WorldPath, WorldPath[]>(),
    terminal: WorldPath[] = [];
  const occupied = new Set<string>();
  const crossings = base.paths.filter((p) => p.kind === "bridge");
  for (const lecture of catalog.lectureBlocks) {
    if (
      lecture.worldId !== world.id ||
      !lecture.outpostId ||
      !lecture.reviewItemIds.length ||
      occupied.has(lecture.lectureBlockId) ||
      occupied.has(lecture.outpostId)
    )
      continue;
    const region = base.regions.find((r) => r.id === lecture.lectureBlockId);
    const cp = region?.checkpoints.at(-1);
    if (!region || !cp) continue;
    const crossing = base.paths.find(
      (path) =>
        path.from === cp.id &&
        path.kind === "bridge" &&
        !region.checkpoints.some((c) => c.id === path.to),
    );
    const {
      center: best,
      position,
      rotation,
      approach,
      exit,
    } = placeHub(base, region, cp, crossing, outposts, crossings);
    occupied.add(lecture.lectureBlockId);
    occupied.add(lecture.outpostId);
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
    const ramp: WorldPath = {
      id: lecture.outpostId + "-approach",
      from: cp.id,
      to: lecture.outpostId,
      regionIndex: region.index,
      kind: "road",
      points: approach,
      hubApproach: true,
    };
    const [arrival] = courtyardPaths([ramp], base.checkpoints, base.regions);
    // Keep the landing exactly shared even if a detour was necessary.
    if (crossing) {
      const bridge = {
        ...crossing,
        from: lecture.outpostId,
        points: exit,
        hubDeparture: true,
      };
      const [departure] = courtyardPaths(
        [bridge],
        base.checkpoints,
        base.regions,
      );
      replaced.set(crossing, [
        gradeLanding(arrival, best),
        gradeLanding(departure, best),
      ]);
      crossings.splice(crossings.indexOf(crossing), 1, departure, arrival);
    } else terminal.push(gradeLanding(arrival, best));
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
    paths: base.paths
      .flatMap((path) => replaced.get(path) ?? [path])
      .concat(terminal),
  };
}
