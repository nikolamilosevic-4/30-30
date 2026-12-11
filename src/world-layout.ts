import type { Level, World } from "./domain";
import {
  studyRegions,
  studyTerritories,
  studyFaculties,
  type StudyRegion,
  type StudyTerritory,
} from "./regions";

export type Point3 = [number, number, number];
export type ViewMode = "atlas" | "faculty" | "territory" | "region" | "explore";
export interface Biome {
  architecture?: "classical" | "neural" | "cognitive";
  cognitiveMotif?: number;
  neuralMotif?: number;
  name: string;
  land: string;
  high: string;
  rock: string;
  foliage: string;
  accent: string;
  elevation: number;
  relief: number;
  feature:
    | "forest"
    | "coast"
    | "mountain"
    | "canyon"
    | "terrace"
    | "wetland"
    | "islands"
    | "cavern"
    | "snow"
    | "summit";
}
// Geography describes scenery only; it never creates or renames curriculum content.
export const BIOMES: Biome[] = [
  {
    name: "Highland forest",
    land: "#66815a",
    high: "#b3b287",
    rock: "#4a605b",
    foliage: "#315746",
    accent: "#e5ce8e",
    elevation: 15,
    relief: 7,
    feature: "forest",
  },
  {
    name: "Coastal cliffs",
    land: "#8da88b",
    high: "#d6c9a0",
    rock: "#63818b",
    foliage: "#467f6b",
    accent: "#8ff5d3",
    elevation: 10,
    relief: 5,
    feature: "coast",
  },
  {
    name: "Mountain passes",
    land: "#74856d",
    high: "#d2d3b8",
    rock: "#6a7680",
    foliage: "#4b6962",
    accent: "#c9e6d1",
    elevation: 26,
    relief: 13,
    feature: "mountain",
  },
  {
    name: "Sandstone canyon",
    land: "#bc8d63",
    high: "#e1c192",
    rock: "#855f50",
    foliage: "#7a8060",
    accent: "#ffce87",
    elevation: 18,
    relief: 11,
    feature: "canyon",
  },
  {
    name: "Terraced gardens",
    land: "#7e9661",
    high: "#c5b780",
    rock: "#636e55",
    foliage: "#547849",
    accent: "#d7f0a2",
    elevation: 24,
    relief: 10,
    feature: "terrace",
  },
  {
    name: "Flooded valleys",
    land: "#6f9791",
    high: "#aec3aa",
    rock: "#526f79",
    foliage: "#35716d",
    accent: "#90e4ec",
    elevation: 9,
    relief: 4,
    feature: "wetland",
  },
  {
    name: "Suspended islands",
    land: "#839793",
    high: "#dbd2b4",
    rock: "#686f8d",
    foliage: "#587c85",
    accent: "#bde6ff",
    elevation: 36,
    relief: 8,
    feature: "islands",
  },
  {
    name: "Crystal caverns",
    land: "#6c7d91",
    high: "#b5b7d4",
    rock: "#505a79",
    foliage: "#555e85",
    accent: "#c6acff",
    elevation: 20,
    relief: 9,
    feature: "cavern",
  },
  {
    name: "Alpine ridges",
    land: "#92a7ae",
    high: "#edf1e8",
    rock: "#626f85",
    foliage: "#59727d",
    accent: "#c5eeff",
    elevation: 34,
    relief: 14,
    feature: "snow",
  },
  {
    name: "Summit sanctuary",
    land: "#b6a77d",
    high: "#ece0ba",
    rock: "#807967",
    foliage: "#7b895b",
    accent: "#ffe6a3",
    elevation: 44,
    relief: 10,
    feature: "summit",
  },
];
export interface RegionTerrain extends StudyRegion {
  territoryIndex: number;
  index: number;
  seed: number;
  center: Point3;
  radius: number;
  biome: Biome;
  checkpoints: WorldCheckpoint[];
}
export interface WorldCheckpoint {
  id: string;
  level: Level;
  regionIndex: number;
  position: Point3;
}
export interface WorldPath {
  id: string;
  from: string;
  to: string;
  regionIndex: number;
  kind: "road" | "bridge" | "tunnel";
  points: Point3[];
}
export interface WorldLayout {
  faculties: TerritoryTerrain[];
  outposts?: import("./research-layout").ResearchOutpostSite[];
  territories: TerritoryTerrain[];
  regions: RegionTerrain[];
  checkpoints: WorldCheckpoint[];
  paths: WorldPath[];
  gate: Point3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}
export interface TerritoryTerrain extends StudyTerritory {
  index: number;
  regionIndices: number[];
  center: Point3;
  bounds: WorldLayout["bounds"];
  accent: string;
}
const COGNITIVE_BIOMES: Biome[] = [
  {
    ...BIOMES[1],
    name: "Optical observatories",
    land: "#517d91",
    high: "#b3d4dd",
    rock: "#344f6d",
    accent: "#8ee5ff",
    elevation: 22,
    relief: 9,
  },
  {
    ...BIOMES[6],
    name: "Attention networks",
    land: "#7b729b",
    high: "#d2c3dd",
    rock: "#4f456e",
    accent: "#e5aaff",
    elevation: 39,
    relief: 10,
  },
  {
    ...BIOMES[4],
    name: "Memory archives",
    land: "#7a8a74",
    high: "#d6c9a8",
    rock: "#5c665b",
    accent: "#f4d197",
    elevation: 29,
    relief: 10,
  },
  {
    ...BIOMES[5],
    name: "Parallel visual pathways",
    land: "#428e91",
    high: "#a8d7ce",
    rock: "#2e5e70",
    accent: "#96ffde",
    elevation: 20,
    relief: 8,
  },
  {
    ...BIOMES[2],
    name: "Motor-control ridges",
    land: "#a28370",
    high: "#ddc5ad",
    rock: "#6e585d",
    accent: "#ffbd91",
    elevation: 44,
    relief: 14,
  },
  {
    ...BIOMES[9],
    name: "Social cognition forum",
    land: "#76879f",
    high: "#c6cce2",
    rock: "#4e5476",
    accent: "#c4c5ff",
    elevation: 35,
    relief: 11,
  },
].map((b, cognitiveMotif) => ({
  ...b,
  architecture: "cognitive",
  cognitiveMotif,
}));
const NEURAL_BIOMES: Biome[] = [
  {
    ...BIOMES[0],
    name: "Dendritic highlands",
    land: "#456d82",
    high: "#9cbed0",
    rock: "#30475e",
    foliage: "#538d9c",
    accent: "#77f1e7",
    elevation: 22,
    relief: 10,
    architecture: "neural",
    neuralMotif: 0,
  },
  {
    ...BIOMES[4],
    name: "Cortical terraces",
    land: "#82718f",
    high: "#c3accc",
    rock: "#544762",
    foliage: "#9a81a9",
    accent: "#f6c6d6",
    elevation: 36,
    relief: 14,
    architecture: "neural",
    neuralMotif: 1,
  },
  {
    ...BIOMES[1],
    name: "Sensory waterways",
    land: "#417c86",
    high: "#a4d5ce",
    rock: "#31556d",
    foliage: "#68b2a7",
    accent: "#9af6be",
    elevation: 17,
    relief: 8,
    architecture: "neural",
    neuralMotif: 2,
  },
  {
    ...BIOMES[2],
    name: "Motor circuit ridges",
    land: "#566d9e",
    high: "#b3c2e6",
    rock: "#38445e",
    foliage: "#667fbd",
    accent: "#ffce87",
    elevation: 46,
    relief: 16,
    architecture: "neural",
    neuralMotif: 3,
  },
  {
    ...BIOMES[7],
    name: "Neurochemical caverns",
    land: "#695c92",
    high: "#bab0dd",
    rock: "#3b355e",
    foliage: "#8473b7",
    accent: "#c4a0ff",
    elevation: 29,
    relief: 12,
    architecture: "neural",
    neuralMotif: 4,
  },
];
export interface NavigationTelemetry {
  position: Point3;
  moving: boolean;
  arrivedId: string;
  cameraSettled: boolean;
  motion?: "fly" | "walk" | "idle";
  speed?: number;
  jumping?: boolean;
}
/** Shared entrance court, outside every authored topic-house footprint. */
export const topicEntrance = (cp: WorldCheckpoint): Point3 => [
  cp.position[0],
  cp.position[1],
  cp.position[2] + 6.8,
];
export function hashText(text: string) {
  let hash = 2166136261;
  for (const c of text) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return hash >>> 0;
}
export const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
export const distance = (a: Point3, b: Point3) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function terrainHeight(
  region: Pick<RegionTerrain, "center" | "seed" | "biome" | "radius">,
  x: number,
  z: number,
) {
  const u = x - region.center[0],
    v = z - region.center[2],
    s = region.seed % 100;
  let shape =
    Math.sin(u * 0.055 + s) * Math.cos(v * 0.041 + s * 0.4) * 0.52 +
    Math.sin((u + v) * 0.039 - s) * 0.3 +
    Math.cos(v * 0.08) * 0.18;
  if (region.biome.feature === "canyon")
    shape = Math.abs(Math.sin(u * 0.045 + v * 0.025)) * 1.3 - 0.6;
  if (region.biome.feature === "terrace") shape = Math.round(shape * 4) / 4;
  return region.center[1] + region.biome.relief * shape;
}
export function shorelineRadius(region: RegionTerrain, angle: number) {
  return (
    region.radius *
    (0.95 +
      0.065 * Math.sin(angle * 3 + region.seed) +
      0.035 * Math.cos(angle * 5 - region.seed))
  );
}
export function levelCourts(
  region: RegionTerrain,
  x: number,
  z: number,
  height: number,
) {
  for (const cp of region.checkpoints) {
    const d = Math.hypot(x - cp.position[0], z - cp.position[2] - 2.8);
    const t = Math.max(0, Math.min(1, (d - 9.5) / 5)),
      blend = t * t * (3 - 2 * t);
    if (t < 1) height = (cp.position[1] - 0.65) * (1 - blend) + height * blend;
  }
  return height;
}
/** Reserve a real, wide route around buildings before terrain and foliage are
 * placed. The same roads are used by rendering, scenery clearance and walking. */
export function courtyardPaths(
  paths: WorldPath[],
  checkpoints: WorldCheckpoint[],
  regions: RegionTerrain[],
) {
  type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
  const crosses = (a: Point3, b: Point3, r: Rect) => {
    let lo = 0,
      hi = 1;
    for (const [k, min, max] of [
      [0, r.minX, r.maxX],
      [2, r.minZ, r.maxZ],
    ]) {
      const d = b[k] - a[k];
      if (Math.abs(d) < 1e-8) {
        if (a[k] <= min || a[k] >= max) return false;
      } else {
        const u = (min - a[k]) / d,
          v = (max - a[k]) / d;
        lo = Math.max(lo, Math.min(u, v));
        hi = Math.min(hi, Math.max(u, v));
      }
    }
    return lo < hi - 0.00001 && hi > 0 && lo < 1;
  };
  return paths.map((path) => {
    const a = path.points[0],
      b = path.points.at(-1)!;
    const rects = checkpoints
      .filter(
        (c) =>
          c.position[0] > Math.min(a[0], b[0]) - 20 &&
          c.position[0] < Math.max(a[0], b[0]) + 20 &&
          c.position[2] > Math.min(a[2], b[2]) - 20 &&
          c.position[2] < Math.max(a[2], b[2]) + 20,
      )
      .map((c) => ({
        minX: c.position[0] - 7.8,
        maxX: c.position[0] + 7.8,
        minZ: c.position[2] - 8.8,
        maxZ: c.position[2] + 5,
      }));
    if (
      !path.points.some(
        (p, i) => i && rects.some((r) => crosses(path.points[i - 1], p, r)),
      )
    )
      return path;
    const nodes: Point3[] = [
      a,
      b,
      ...rects.flatMap(
        (r) =>
          [
            [r.minX - 0.5, 0, r.minZ - 0.5],
            [r.minX - 0.5, 0, r.maxZ + 0.5],
            [r.maxX + 0.5, 0, r.minZ - 0.5],
            [r.maxX + 0.5, 0, r.maxZ + 0.5],
          ] as Point3[],
      ),
    ];
    const costs = nodes.map(() => Infinity),
      previous = nodes.map(() => -1),
      visited = new Set<number>();
    costs[0] = 0;
    while (visited.size < nodes.length) {
      let u = -1;
      for (let i = 0; i < nodes.length; i++)
        if (!visited.has(i) && (u < 0 || costs[i] < costs[u])) u = i;
      if (u < 0 || !Number.isFinite(costs[u])) break;
      if (u === 1) break;
      visited.add(u);
      nodes.forEach((v, i) => {
        if (visited.has(i) || rects.some((r) => crosses(nodes[u], v, r)))
          return;
        const cost =
          costs[u] + Math.hypot(nodes[u][0] - v[0], nodes[u][2] - v[2]);
        if (cost < costs[i]) {
          costs[i] = cost;
          previous[i] = u;
        }
      });
    }
    if (!Number.isFinite(costs[1])) return path;
    const chain: Point3[] = [];
    for (let i = 1; i >= 0; i = previous[i]) {
      chain.unshift(nodes[i]);
      if (i === 0) break;
    }
    const total = costs[1];
    let traveled = 0;
    const points: Point3[] = [];
    chain.forEach((p, i) => {
      if (!i) {
        points.push([...a]);
        return;
      }
      const q = chain[i - 1],
        length = Math.hypot(p[0] - q[0], p[2] - q[2]),
        steps = Math.ceil(length / 1.2);
      for (let j = 1; j <= steps; j++) {
        const f = j / steps,
          t = (traveled + length * f) / total,
          x = q[0] + (p[0] - q[0]) * f,
          z = q[2] + (p[2] - q[2]) * f;
        points.push([
          x,
          path.kind === "bridge"
            ? a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * 5
            : levelCourts(
                regions[path.regionIndex],
                x,
                z,
                terrainHeight(regions[path.regionIndex], x, z),
              ) + 0.65,
          z,
        ]);
      }
      traveled += length;
    });
    points[points.length - 1] = [...b];
    return { ...path, points };
  });
}
function localSites(count: number, seed: number): Point3[] {
  if (!count) return [];
  if (count === 1) return [[0, 0, 0]];
  const cloud = Array.from({ length: count }, (_, i): Point3 => {
    const theta = i * 2.399963 + seed * 0.013,
      r = 14.5 * Math.sqrt(i + 0.55);
    return [Math.cos(theta) * r * 1.12, 0, Math.sin(theta) * r * 0.96];
  });
  // Nearest-neighbor walk through an organic point cloud, followed by uncrossing.
  // This yields winding routes with well-separated stops, without a repeated row grid.
  const route: Point3[] = [];
  let cursor = cloud.reduce((a, b) => (a[2] > b[2] ? a : b));
  while (cloud.length) {
    route.push(cursor);
    cloud.splice(cloud.indexOf(cursor), 1);
    if (cloud.length)
      cursor = cloud.reduce((a, b) =>
        distance(cursor, a) < distance(cursor, b) ? a : b,
      );
  }
  for (let pass = 0; pass < 4; pass++)
    for (let i = 0; i < route.length - 3; i++)
      for (let j = i + 2; j < route.length - 1; j++) {
        if (
          distance(route[i], route[j]) +
            distance(route[i + 1], route[j + 1]) +
            0.1 <
          distance(route[i], route[i + 1]) + distance(route[j], route[j + 1])
        )
          route.splice(i + 1, j - i, ...route.slice(i + 1, j + 1).reverse());
      }
  return route;
}
function curve(
  a: Point3,
  b: Point3,
  bend: number,
  sample: (x: number, z: number, t: number) => number,
): Point3[] {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    length = Math.hypot(dx, dz) || 1;
  const steps = Math.max(20, Math.ceil(length / 1.5));
  return Array.from({ length: steps }, (_, i): Point3 => {
    if (i === 0) return [...a];
    if (i === steps - 1) return [...b];
    const t = i / (steps - 1),
      sway = Math.sin(t * Math.PI) * bend;
    const x = a[0] + dx * t - (dz / length) * sway,
      z = a[2] + dz * t + (dx / length) * sway;
    return [x, sample(x, z, t), z];
  });
}
export function buildWorldLayout(world: World): WorldLayout {
  const groups = studyRegions(world);
  if (!groups.length)
    groups.push({
      id: `${world.id}-empty-landscape`,
      title: "Syllabus pending",
      levels: [],
    });
  const sections = studyTerritories(world);
  const shapes = groups.map((r) =>
    localSites(r.levels.length, hashText(r.id) % 1000).map((p): Point3 =>
      sections.length ? [p[0] * 1.22, 0, p[2] * 1.22] : p,
    ),
  );
  const radii = shapes.map((points) =>
    Math.max(37, ...points.map((p) => Math.hypot(p[0], p[2]) + 23)),
  );
  const cols = Math.max(1, Math.ceil(Math.sqrt(groups.length * 0.8)));
  const pitch = Math.max(...radii) * 2.65;
  // Pack lectures inside their actual source territories, then arrange those
  // clusters around a connected archipelago. Both scales derive from content.
  const clusters = sections.map((s) => {
    const indices = s.regions.map((r) =>
      groups.findIndex((g) => g.id === r.id),
    );
    const columns = Math.max(1, Math.ceil(Math.sqrt(indices.length)));
    const rows = Math.ceil(indices.length / columns);
    const span = Math.max(37, ...indices.map((i) => radii[i])) * 2.4;
    return {
      indices,
      columns,
      rows,
      span,
      radius:
        Math.hypot(((columns - 1) * span) / 2, ((rows - 1) * span) / 2) +
        span / 2 +
        25,
    };
  });
  const orbit =
    sections.length > 1
      ? Math.max(...clusters.map((c) => c.radius)) /
          Math.sin(Math.PI / Math.max(3, sections.length)) +
        70
      : 0;
  const placements = new Map<
    number,
    { x: number; z: number; territory: number }
  >();
  clusters.forEach((c, territory) => {
    const angle = Math.PI / 2 - (territory * Math.PI * 2) / sections.length;
    c.indices.forEach((index, i) => {
      const row = Math.floor(i / c.columns),
        col = row % 2 ? c.columns - 1 - (i % c.columns) : i % c.columns;
      placements.set(index, {
        territory,
        x: Math.cos(angle) * orbit + (col - (c.columns - 1) / 2) * c.span,
        z: Math.sin(angle) * orbit - (row - (c.rows - 1) / 2) * c.span,
      });
    });
  });
  // A separate continent per supplied faculty, with territory-sized bays.
  // Packing derives from region populations; no checkpoint counts are fixed.
  const facultyGroups = studyFaculties(world);
  if (facultyGroups.length) {
    let continentX = 0;
    facultyGroups.forEach((faculty) => {
      const members = faculty.territories.map((t) =>
        sections.findIndex((s) => s.id === t.id),
      );
      // Compact coastal shelves sized to their actual lectures. The old layout
      // multiplied the largest cluster radius across both continents, creating
      // enormous empty interiors and long bridges between small study districts.
      const widths = members.map(
        (ti) =>
          (clusters[ti].columns - 1) * clusters[ti].span +
          Math.max(...clusters[ti].indices.map((i) => radii[i])) * 2,
      );
      const heights = members.map(
        (ti) =>
          (clusters[ti].rows - 1) * clusters[ti].span +
          Math.max(...clusters[ti].indices.map((i) => radii[i])) * 2,
      );
      const columns = Math.min(2, members.length);
      const columnWidths = Array.from({ length: columns }, (_, col) =>
        Math.max(...widths.filter((_, i) => i % columns === col)),
      );
      let rowZ = 0;
      members.forEach((ti, local) => {
        const c = clusters[ti];
        if (local > 0 && local % columns === 0)
          rowZ += Math.max(...heights.slice(local - columns, local)) + 55;
        const col = local % columns;
        const anchorX =
          continentX +
          columnWidths.slice(0, col).reduce((a, b) => a + b + 55, 0) +
          widths[local] / 2;
        const anchorZ = -rowZ - heights[local] / 2;
        c.indices.forEach((index, i) => {
          const row = Math.floor(i / c.columns),
            col = row % 2 ? c.columns - 1 - (i % c.columns) : i % c.columns;
          placements.set(index, {
            territory: ti,
            x: anchorX + (col - (c.columns - 1) / 2) * c.span,
            z: anchorZ - (row - (c.rows - 1) / 2) * c.span,
          });
        });
      });
      continentX +=
        columnWidths.reduce((a, b) => a + b, 0) + (columns - 1) * 55 + 180;
    });
  }
  const regions: RegionTerrain[] = groups.map((group, index) => {
    const placement = placements.get(index);
    const row = Math.floor(index / cols),
      col = row % 2 ? cols - 1 - (index % cols) : index % cols;
    const seed = hashText(group.id) % 1000,
      baseBiome = BIOMES[(index + (world.order - 3 + 10) * 2) % BIOMES.length];
    const biome =
      world.order === 4 && placement
        ? COGNITIVE_BIOMES[placement.territory % COGNITIVE_BIOMES.length]
        : world.order === 2 && placement
          ? {
              ...NEURAL_BIOMES[placement.territory % NEURAL_BIOMES.length],
              elevation:
                NEURAL_BIOMES[placement.territory % NEURAL_BIOMES.length]
                  .elevation +
                (index % 3) * 4,
            }
          : world.order === 3
            ? BIOMES[index % BIOMES.length]
            : world.order === 5
              ? {
                  ...baseBiome,
                  architecture: "classical" as const,
                  land: [
                    "#b49a70",
                    "#849d8b",
                    "#c2a780",
                    "#967d83",
                    "#a7b3b0",
                    "#c4a878",
                    "#9b9d72",
                    "#aab39c",
                  ][index % 8],
                  high: [
                    "#e2cb9a",
                    "#d4d7b4",
                    "#efd7b0",
                    "#d5b6b0",
                    "#e5e3d5",
                    "#f1deb2",
                    "#ded0a0",
                    "#dfcfab",
                  ][index % 8],
                  rock: ["#806d58", "#607d7a", "#8e7564", "#6e647b"][index % 4],
                  foliage: "#617965",
                  accent: "#f5c68f",
                }
              : {
                  ...baseBiome,
                  accent: [
                    "#7debd8",
                    "#c4a0ff",
                    "#d1e39a",
                    "#a5c9ff",
                    "#f5c68f",
                  ][world.order - 1],
                };
    const center: Point3 = [
      (placement?.x ?? col * pitch) + (noise(seed) - 0.5) * 12,
      biome.elevation,
      (placement?.z ?? -row * pitch) + (noise(seed + 1) - 0.5) * 16,
    ];
    const region: RegionTerrain = {
      ...group,
      index,
      territoryIndex: placement?.territory ?? -1,
      seed,
      center,
      radius: radii[index],
      biome,
      checkpoints: [],
    };
    region.checkpoints = group.levels.map((level, i) => {
      const local = shapes[index][i],
        x = center[0] + local[0],
        z = center[2] + local[2];
      return {
        id: level.id,
        level,
        regionIndex: index,
        position: [x, terrainHeight(region, x, z) + 0.65, z],
      };
    });
    return region;
  });
  const checkpoints = regions.flatMap((r) => r.checkpoints),
    paths: WorldPath[] = [];
  checkpoints.forEach((cp, i) => {
    const parents = cp.level.prerequisiteLevelIds.length
      ? cp.level.prerequisiteLevelIds
      : i
        ? [checkpoints[i - 1].id]
        : [];
    parents.forEach((parent) => {
      const prior = checkpoints.find((c) => c.id === parent);
      if (!prior) return;
      const region = regions[cp.regionIndex],
        bridge = prior.regionIndex !== cp.regionIndex;
      const tunnel =
        !bridge &&
        ["cavern", "mountain", "canyon"].includes(region.biome.feature) &&
        region.checkpoints.indexOf(cp) === 2;
      const points = curve(
        topicEntrance(prior),
        topicEntrance(cp),
        (noise(hashText(cp.id)) - 0.5) * (bridge ? 16 : 9),
        (x, z, t) =>
          bridge
            ? prior.position[1] +
              (cp.position[1] - prior.position[1]) * t +
              Math.sin(t * Math.PI) * 5
            : levelCourts(region, x, z, terrainHeight(region, x, z)) + 0.65,
      );
      paths.push({
        id: `${parent}--${cp.id}`,
        from: parent,
        to: cp.id,
        regionIndex: cp.regionIndex,
        kind: bridge ? "bridge" : tunnel ? "tunnel" : "road",
        points,
      });
    });
  });
  const finalRegion = regions.at(-1)!,
    last = checkpoints.at(-1),
    v = last
      ? [
          last.position[0] - finalRegion.center[0],
          last.position[2] - finalRegion.center[2],
        ]
      : [0, -1];
  if (Math.hypot(...v) < 1) v.splice(0, 2, 0, -1);
  const length = Math.hypot(...v),
    gate: Point3 = [
      finalRegion.center[0] + (v[0] / length) * (finalRegion.radius + 21),
      finalRegion.center[1] + 12,
      finalRegion.center[2] + (v[1] / length) * (finalRegion.radius + 21),
    ];
  if (last)
    paths.push({
      id: "final-exam-approach",
      from: last.id,
      to: "$exam",
      regionIndex: regions.length - 1,
      kind: "bridge",
      points: curve(
        topicEntrance(last),
        gate,
        4,
        (_x, _z, t) =>
          last.position[1] +
          (gate[1] - last.position[1]) * t +
          Math.sin(t * Math.PI) * 2,
      ),
    });
  const bounds = {
    minX: Math.min(gate[0] - 14, ...regions.map((r) => r.center[0] - r.radius)),
    maxX: Math.max(gate[0] + 14, ...regions.map((r) => r.center[0] + r.radius)),
    minZ: Math.min(gate[2] - 14, ...regions.map((r) => r.center[2] - r.radius)),
    maxZ: Math.max(gate[2] + 14, ...regions.map((r) => r.center[2] + r.radius)),
  };
  const territories: TerritoryTerrain[] = sections.map((s, index) => {
    const members = regions.filter((r) => r.territoryIndex === index);
    const bounds = {
      minX: Math.min(...members.map((r) => r.center[0] - r.radius)),
      maxX: Math.max(...members.map((r) => r.center[0] + r.radius)),
      minZ: Math.min(...members.map((r) => r.center[2] - r.radius)),
      maxZ: Math.max(...members.map((r) => r.center[2] + r.radius)),
    };
    return {
      ...s,
      index,
      regionIndices: members.map((r) => r.index),
      bounds,
      center: [
        (bounds.minX + bounds.maxX) / 2,
        Math.max(...members.map((r) => r.center[1])),
        (bounds.minZ + bounds.maxZ) / 2,
      ],
      accent: members[0]?.biome.accent ?? "#c4a0ff",
    };
  });
  const faculties: TerritoryTerrain[] = facultyGroups.map((faculty, index) => {
    const members = territories.filter((t) =>
      faculty.territories.some((s) => s.id === t.id),
    );
    const bounds = {
      minX: Math.min(...members.map((t) => t.bounds.minX)) - 40,
      maxX: Math.max(...members.map((t) => t.bounds.maxX)) + 40,
      minZ: Math.min(...members.map((t) => t.bounds.minZ)) - 40,
      maxZ: Math.max(...members.map((t) => t.bounds.maxZ)) + 40,
    };
    return {
      ...faculty,
      index,
      regionIndices: members.flatMap((t) => t.regionIndices),
      bounds,
      center: [
        (bounds.minX + bounds.maxX) / 2,
        8,
        (bounds.minZ + bounds.maxZ) / 2,
      ],
      accent: members[0]?.accent ?? "#b4d2ff",
    };
  });
  return {
    faculties,
    territories,
    regions,
    checkpoints,
    paths: courtyardPaths(paths, checkpoints, regions),
    gate,
    bounds,
  };
}
export function routeBetween(
  layout: WorldLayout,
  from: string,
  to: string,
): Point3[] {
  if (from === to) return [];
  const queue: [string, Point3[]][] = [[from, []]],
    seen = new Set<string>();
  while (queue.length) {
    const [id, points] = queue.shift()!;
    if (id === to) return points;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const path of layout.paths) {
      if (path.from === id && !seen.has(path.to))
        queue.push([path.to, [...points, ...path.points]]);
      else if (path.to === id && !seen.has(path.from))
        queue.push([path.from, [...points, ...path.points.slice().reverse()]]);
    }
  }
  return [];
}

/** Retarget on the current road instead of completing an obsolete journey first. */
export function routeFromPosition(
  layout: WorldLayout,
  position: Point3,
  to: string,
): Point3[] {
  let closest: { path: WorldPath; index: number } | undefined,
    nearest = Infinity;
  for (const path of layout.paths)
    path.points.forEach((point, index) => {
      const d = distance(point, position);
      if (d < nearest) {
        nearest = d;
        closest = { path, index };
      }
    });
  if (!closest) return [];
  const { path, index } = closest;
  const a = [
    ...path.points.slice(0, index + 1).reverse(),
    ...routeBetween(layout, path.from, to),
  ];
  const b = [...path.points.slice(index), ...routeBetween(layout, path.to, to)];
  const length = (points: Point3[]) =>
    points.reduce(
      (sum, p, i) => sum + distance(i ? points[i - 1] : position, p),
      0,
    );
  return length(a) < length(b) ? a : b;
}
