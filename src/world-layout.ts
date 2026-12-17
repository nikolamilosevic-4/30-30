import { readingHouse } from "./mandatory-readings";
import { assignmentRouteStop, type Level, type World } from "./domain";
import { campusDistrict, campusWorldId } from "./campus-design";
import {
  studyRegions,
  studyTerritories,
  studyFaculties,
  type StudyRegion,
  type StudyTerritory,
} from "./regions";

export type Point3 = [number, number, number];
export type ViewMode = "atlas" | "faculty" | "territory" | "region" | "explore";
export function worldArtOrder(world: World) {
  return world.id === "programming-cs" ? 1 : world.order;
}
export interface Biome {
  form?: "ascent" | "maze" | "cortex";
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
  entrance?: Point3;
  rotation?: number;
}
export interface WorldPath {
  hubApproach?: boolean;
  hubDeparture?: boolean;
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
  gate?: Point3;
  examTopicId?: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}
export interface TerritoryTerrain extends StudyTerritory {
  index: number;
  regionIndices: number[];
  center: Point3;
  bounds: WorldLayout["bounds"];
  accent: string;
}
const languageBiomes: Biome[] = [
  { ...BIOMES[4], name: "Ochre clay terraces", land: "#819a67", high: "#d2c386", rock: "#8e645d", accent: "#f6c984", elevation: 22, relief: 7 },
  { ...BIOMES[1], name: "Reed shores", land: "#6e9c81", high: "#c2be7e", rock: "#5c797b", accent: "#a7e4c4", elevation: 17, relief: 6 },
  { ...BIOMES[3], name: "Apricot sandstone", land: "#c3a36d", high: "#e4be8b", rock: "#a27870", accent: "#fddca3", elevation: 28, relief: 8 },
  { ...BIOMES[4], name: "Violet limestone gardens", land: "#859d72", high: "#c7c193", rock: "#827386", accent: "#d9bce9", elevation: 30, relief: 10 },
  { ...BIOMES[0], name: "Sage hills", land: "#6d8e74", high: "#b4b478", rock: "#686c7d", accent: "#bce3ba", elevation: 20, relief: 8 },
  { ...BIOMES[1], name: "Celadon headlands", land: "#79a38e", high: "#b5c486", rock: "#5e8a89", accent: "#a6ded4", elevation: 23, relief: 7 },
  { ...BIOMES[4], name: "Brick and persimmon terraces", land: "#899c69", high: "#c7b364", rock: "#966f72", accent: "#f2a88f", elevation: 32, relief: 11 },
  { ...BIOMES[3], name: "Rose clay ridges", land: "#b39370", high: "#e0bc8c", rock: "#8e6274", accent: "#ffd29a", elevation: 30, relief: 9 },
  { ...BIOMES[0], name: "Saffron canopy", land: "#79976d", high: "#cab575", rock: "#776c7e", accent: "#f2c08a", elevation: 30, relief: 10 },
  { ...BIOMES[1], name: "Lavender coves", land: "#91a985", high: "#c4c58e", rock: "#807f9c", accent: "#c5caff", elevation: 17, relief: 6 },
];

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
  cameraRight?: Point3;
  moving: boolean;
  arrivedId: string;
  cameraSettled: boolean;
  motion?: "fly" | "walk" | "idle";
  speed?: number;
  jumping?: boolean;
}
/** Shared entrance court, outside every authored topic-house footprint. */
export const topicEntrance = (cp: WorldCheckpoint): Point3 =>
  cp.entrance ?? [cp.position[0], cp.position[1], cp.position[2] + 6.8];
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
  region: Pick<RegionTerrain, "center" | "seed" | "biome" | "radius"> & { id?: string },
  x: number,
  z: number,
) {
  const u = x - region.center[0],
    v = z - region.center[2],
    s = region.seed % 100;
  if (region.biome.form === "ascent")
    return region.center[1] - v * .235 + Math.sin(u * .06 + s) * .5;
  if (region.biome.form === "maze")
    return region.center[1] + .23 * Math.sin(u * .04 + s) - .004 * v;
  let shape =
    Math.sin(u * 0.055 + s) * Math.cos(v * 0.041 + s * 0.4) * 0.52 +
    Math.sin((u + v) * 0.039 - s) * 0.3 +
    Math.cos(v * 0.08) * 0.18;
  if (region.biome.feature === "canyon")
    shape = Math.abs(Math.sin(u * 0.045 + v * 0.025)) * 1.3 - 0.6;
  if (region.biome.feature === "terrace") {
    const level = Math.floor(shape * 4);
    const t = shape * 4 - level;
    shape = region.id?.startsWith("human-language-")
      ? (level + t * t * (3 - 2 * t)) / 4
      : Math.round(shape * 4) / 4;
  }
  return region.center[1] + region.biome.relief * shape;
}
export function shorelineRadius(region: RegionTerrain, angle: number) {
  if (region.biome.form === "maze")
    return region.radius / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
  return (
    region.radius *
    (0.95 +
      0.065 * Math.sin(angle * 3 + region.seed) +
      0.035 * Math.cos(angle * 5 - region.seed))
  );
}
export function surfaceRadius(region: RegionTerrain, angle: number) {
  return shorelineRadius(region, angle) * (region.biome.form === "maze"
    ? 1 : 1 + .018 * Math.sin(angle * 13 + region.seed));
}
export function levelCourts(
  region: RegionTerrain,
  x: number,
  z: number,
  height: number,
) {
  for (const cp of region.checkpoints) {
    if (cp.entrance) {
      if (readingHouse(cp.id)) {
        const d = Math.hypot(x - cp.position[0], z - cp.position[2]);
        const t = Math.max(0, Math.min(1, (d - 4.7) / 2.8));
        if (t < 1) height += (cp.position[1] - 0.65 - height) * (1 - t*t*(3-2*t));
      }
      continue;
    }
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
  const routed = paths.map((path) => {
    const a = path.points[0],
      b = path.points.at(-1)!;
    const rects = checkpoints
      .filter(
        (c) =>
          !c.entrance &&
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
  if (regions[0]?.biome.form !== "ascent") return routed;
  // Bridges can start or end partway up a sloped terrace. Lift only the
  // intervening deck samples, including research approaches, above its lip.
  return routed.map(path=>{
    if(path.kind!=="bridge")return path;
    const points=path.points.map(([x,y,z],i):Point3=>{
      if(i && i<path.points.length-1)for(const r of regions){
        const dx=x-r.center[0],dz=z-r.center[2];
        const d=Math.hypot(dx,dz);
        if(d>r.radius*1.12)continue;
        const edge=surfaceRadius(r,Math.atan2(dz,dx));
        if(d>edge+3)continue;
        const ground=levelCourts(r,x,z,terrainHeight(r,x,z));
        y=Math.max(y,ground+.71);
      }
      return [x,y,z];
    });
    // Ease both approaches out into the span without moving the landings.
    for (const step of [1,-1]){
      for(let i=step===1?1:points.length-2;i>0 && i<points.length-1;i+=step){
        const p=points[i],prev=points[i-step];
        p[1]=Math.max(p[1],prev[1]-.31*Math.hypot(p[0]-prev[0],p[2]-prev[2]));
      }
    }
    return {...path,points};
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

// Climb in short traverses. Each successive landing gains height, including
// the return leg of each switchback. Keep the entrance courts facing downhill.
function climbingSites(count: number, index: number): Point3[] {
  const across = Math.max(2, Math.round(Math.sqrt(count)));
  return Array.from({ length: count }, (_, i) => {
    const turn = Math.abs(i % (across * 2) - across) - across / 2;
    return [(index % 2 ? -1 : 1) * turn * 22, 0, ((count - 1) / 2 - i) * 12];
  });
}

function gardenSites(count: number, index: number): Point3[] {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const x = (i % columns - (columns - 1) / 2) * 28;
    return [(index + row) % 2 ? -x : x, 0, ((rows - 1) / 2 - row) * 28 - 3.4];
  });
}

const programmingRoute = {
  weeks: "programming-weeks-5-6-7",
  certifications: "programming-certificates",
  last: "programming-final",
};
const csProgrammingRoute = {
  weeks: "programming-cs-weeks-5-6-7",
  certifications: "programming-cs-matlab-academy",
  last: "programming-cs-test",
};
// Reuse the template's visual road seeds without sharing destination or saved IDs.
const csRoadSeeds: Record<string, string> = {
  "programming-cs-clicky-click": "programming-assignment-1",
  "programming-cs-staircase": "programming-mini-assignment-2",
  "programming-cs-anova": "programming-mini-assignment-3",
  [csProgrammingRoute.certifications]: programmingRoute.certifications,
};

function placeCertifications(levels: Level[], sites: Point3[], route: typeof programmingRoute) {
  const index = levels.findIndex(
    (level) => level.id === route.certifications,
  );
  const from =
    sites[levels.findIndex((level) => level.id === route.weeks)];
  const to =
    sites[levels.findIndex((level) => level.id === route.last)];
  if (index < 0 || !from || !to) return;
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const span = Math.hypot(dx, dz);
  if (!span) return;
  const midpoint: Point3 = [(from[0] + to[0]) / 2, 0, (from[2] + to[2]) / 2];
  // Give both approaches room for their entrance courts. Bend the road toward
  // the side with more clearance from existing houses.
  const bend = Math.sqrt(Math.max(0, 24 ** 2 - (span / 2) ** 2));
  const candidates = [-1, 1].map((side): Point3 => [
    midpoint[0] - (dz / span) * bend * side,
    0,
    midpoint[2] + (dx / span) * bend * side,
  ]);
  const otherSites = sites.filter((_, position) => position !== index);
  const clearance = (site: Point3) =>
    Math.min(...otherSites.map((other) => distance(site, other)));
  sites[index] =
    clearance(candidates[0]) >= clearance(candidates[1])
      ? candidates[0]
      : candidates[1];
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
  const isCs = world.id === "programming-cs";
  const artOrder = worldArtOrder(world);
  const matlabRoute = isCs ? csProgrammingRoute : world.id === "programming" ? programmingRoute : undefined;
  const regionSeed = (regionId: string) => hashText(isCs && regionId === "programming-cs-course-route" ? "programming-course-route" : regionId) % 1000;
  if (!groups.length)
    groups.push({
      id: `${world.id}-empty-landscape`,
      title: "Syllabus pending",
      levels: [],
    });
  const sections = studyTerritories(world);
  const ascent = world.id === "cognitive-neuroscience";
  const maze = world.id === "reasoning-decision-making";
  const mappedLevels = groups.map((group) => group.levels.filter((level) => !assignmentRouteStop(level)));
  const shapes = groups.map((r, index) => {
    if (ascent) return climbingSites(mappedLevels[index].length, index);
    if (maze) return gardenSites(mappedLevels[index].length, index);
    const sites = localSites(mappedLevels[index].length, regionSeed(r.id)).map(
      (p): Point3 => (sections.length ? [p[0] * 1.22, 0, p[2] * 1.22] : p),
    );
    if (matlabRoute) placeCertifications(r.levels, sites, matlabRoute);
    return sites;
  });
  const radii = shapes.map((points) =>
    Math.max(37, ...points.map((p) => Math.hypot(p[0], p[2]) + 23)),
  );
  const cols = Math.max(1, Math.ceil(Math.sqrt(groups.length * 0.8)));
  const isBridging = world.id === "bridging-fbn";
  const isTechnology = world.id === "brain-stimulation-multimodal";
  const isLanguage = world.id === "human-language";
  const isCampus = world.id === campusWorldId;
  const pitch = Math.max(...radii) * (isBridging ? 2.16 : 2.65);
  // Pack lectures inside their actual source territories, then arrange those
  // clusters around a connected archipelago. Both scales derive from content.
  const clusters = sections.map((s) => {
    const indices = s.regions.map((r) =>
      groups.findIndex((g) => g.id === r.id),
    );
    const columns = Math.max(1, Math.ceil(Math.sqrt(indices.length)));
    const rows = Math.ceil(indices.length / columns);
    const span = Math.max(37, ...indices.map((i) => radii[i])) * (isTechnology ? 2.16 : isCampus ? 2.22 : 2.4);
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
    const angle = (isTechnology ? .23 : isCampus ? 1.15 : Math.PI / 2) - (territory * Math.PI * 2) / sections.length;
    c.indices.forEach((index, i) => {
      const row = Math.floor(i / c.columns),
        col = row % 2 ? c.columns - 1 - (i % c.columns) : i % c.columns;
      placements.set(index, {
        territory,
        x: Math.cos(angle) * orbit * (isTechnology ? .72 : 1) + (col - (c.columns - 1) / 2) * c.span,
        z: Math.sin(angle) * orbit - (row - (c.rows - 1) / 2) * c.span,
      });
    });
  });
  // A separate continent per supplied faculty, with territory-sized bays.
  // Packing derives from region populations; no checkpoint counts are fixed.
  const facultyGroups = studyFaculties(world);
  if (ascent) {
    // Two adjoining faces of the same massif. Switchbacks run across each
    // face before crossing the saddle to the higher set of lectures.
    const stride = 2 * Math.max(...radii) + 32;
    let left = 0, depth = 0;
    for (const faculty of facultyGroups) {
      const members = groups.map((_, i) => i).filter((i) =>
        faculty.territories.some((s) => sections[placements.get(i)!.territory].id === s.id));
      const columns = Math.max(1, Math.round(Math.sqrt(members.length)));
      const rows = Math.ceil(members.length / columns);
      members.forEach((i, j) => {
        const row = Math.floor(j / columns);
        const width = Math.min(columns, members.length - row * columns);
        const col = (rows - row) % 2 ? j % columns + columns - width : width - 1 - j % columns;
        const site = placements.get(i)!;
        site.x = left + col * stride;
        site.z = -depth - row * stride;
      });
      left += columns * stride + 126;
      depth += (rows - 1) * stride + 50;
    }
  } else if (facultyGroups.length) {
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
  // The source sections wind across the archipelago in reading order. Pack landing
  // islands by the space their topic houses need, including the small appendix.
  if (isLanguage) {
    const rows = Math.ceil(groups.length / cols);
    const cellColumn = (i: number) => Math.floor(i / cols) % 2 ? cols - 1 - (i % cols) : i % cols;
    const columns = Array.from({ length: cols }, (_, c) => Math.max(0, ...radii.filter((_, i) => cellColumn(i) === c)));
    const depths = Array.from({ length: rows }, (_, r) => Math.max(...radii.slice(r * cols, (r + 1) * cols)));
    groups.forEach((_, i) => {
      const c = cellColumn(i), r = Math.floor(i / cols);
      placements.set(i, {
        x: columns[c] + columns.slice(0, c).reduce((a, n) => a + n * 2 + 19, 0) + (r % 2) * 11,
        z: -depths[r] - depths.slice(0, r).reduce((a, n) => a + n * 2 + 26, 0) + Math.sin(c * 1.8) * 8,
        territory: -1,
      });
    });
  }
  let altitude = 24;
  const regions: RegionTerrain[] = groups.map((group, index) => {
    const placement = placements.get(index);
    const districtIndex = placement?.territory ?? 0;
    const district = campusDistrict(districtIndex);
    const row = Math.floor(index / cols),
      col = row % 2 ? cols - 1 - (index % cols) : index % cols;
    const seed = regionSeed(group.id),
      baseBiome = BIOMES[(index + (artOrder - 3 + 10) * 2) % BIOMES.length];
    const biome: Biome =
      isCampus
        ? {
            ...baseBiome,
            name: sections[districtIndex]?.title ?? "Medical Campus",
            land: district.ground,
            high: district.high,
            rock: district.rock,
            foliage: district.foliage,
            accent: district.accent,
            elevation: [18, 30, 15][districtIndex] + (index % 4) * 3,
            relief: [2.4, 3.2, 2.6][districtIndex],
            feature: districtIndex === 2 ? "coast" as const : "terrace" as const,
          }
        : isLanguage
        ? languageBiomes[index % languageBiomes.length]
        : isTechnology
        ? {
            ...BIOMES[6],
            land: index < 5 ? "#556784" : "#4d687f",
            high: index < 5 ? "#8696a9" : "#83aabb",
            rock: "#2b3a51",
            accent: index < 5 ? "#f5b092" : "#92e6e9",
            elevation: [23,34,25,29,39,22,32,28,40,33,45,51][index % 12],
            relief: index < 5 ? 2.9 : 2.04,
          }
      : isBridging
        ? {
            ...BIOMES[([0, 1, 5, 4, 3, 4, 2, 5, 0, 9] as const)[index % 10]],
            accent: index < 3 ? "#f5b69c" : index < 6 ? "#d8d5a2" : "#b7d9d4",
          }
        : world.order === 4 && placement
        ? {
            ...COGNITIVE_BIOMES[placement.territory % COGNITIVE_BIOMES.length],
            form: "ascent",
            elevation: altitude + (shapes[index].length - 1) * 1.41,
          }
        : world.order === 2 && placement
          ? {
              ...NEURAL_BIOMES[placement.territory % NEURAL_BIOMES.length],
              form: "cortex",
              relief: 4.1,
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
                  form: "maze",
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
                  ][artOrder - 1],
                };
    if (ascent) altitude += 2.82 * Math.max(0, shapes[index].length - 1) + 12;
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
    region.checkpoints = mappedLevels[index].map((level, i) => {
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
  const programmingApproach = matlabRoute && Object.values(matlabRoute).every((id) =>
      checkpoints.some((cp) => cp.id === id),
    );
  const finalRegion = regions.at(-1)!,
    last = checkpoints.at(-1),
    v = last
      ? [
          last.position[0] - finalRegion.center[0],
          last.position[2] - finalRegion.center[2],
        ]
      : [0, -1];
  if (ascent || Math.hypot(...v) < 1) v.splice(0, 2, 0, -1);
  const length = Math.hypot(...v),
    gate: Point3 | undefined = world.hasFinalExam === false ? undefined : [
      finalRegion.center[0] + (v[0] / length) * (finalRegion.radius + 21),
      ascent ? altitude + 6 : finalRegion.center[1] + 12,
      finalRegion.center[2] + (v[1] / length) * (finalRegion.radius + 21),
    ];
  // Keep the existing castle transform. The former house site now serves
  // solely as the bend where the island road meets the uphill bridge.
  const examTopic =
    gate && world.id === "programming"
      ? checkpoints.find((cp) => cp.id === programmingRoute.last)
      : undefined;
  const bridgeFoot = examTopic ? topicEntrance(examTopic) : undefined;
  const castleApproach = "$programming-castle-approach";
  if (examTopic && gate) {
    examTopic.position = gate;
    examTopic.entrance = [gate[0], gate[1], gate[2] + 6.8];
  }
  checkpoints.forEach((cp, i) => {
    // The physical route is independent from academic prerequisites.
    const routeParent =
      programmingApproach &&
      (cp.id === matlabRoute.certifications
        ? matlabRoute.weeks
        : cp.id === matlabRoute.last
          ? matlabRoute.certifications
          : null);
    const preceding = checkpoints[i - 1];
    const parents = preceding?.level.resource?.kind === "completion"
      ? [preceding.id]
      : routeParent
      ? [routeParent]
      : cp.level.prerequisiteLevelIds.length
        ? cp.level.prerequisiteLevelIds
        : preceding
          ? [preceding.id]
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
      const start = topicEntrance(prior),
        end = cp === examTopic && bridgeFoot ? bridgeFoot : topicEntrance(cp);
      const sample = (x: number, z: number, t: number) =>
        bridge
          ? prior.position[1] +
            (cp.position[1] - prior.position[1]) * t +
            Math.sin(t * Math.PI) * 5
          : levelCourts(region, x, z, terrainHeight(region, x, z)) + 0.65;
      let points: Point3[];
      if (maze && !bridge) {
        const cornerX = start[0] + (start[0] < region.center[0] ? -12 : 12);
        const turns: Point3[] = Math.abs(end[2] - start[2]) < .1 ? [] : [
          [cornerX, sample(cornerX, start[2], 0), start[2]],
          [cornerX, sample(cornerX, end[2], 1), end[2]],
        ];
        const route = [start, ...turns, end];
        points = route.slice(1).flatMap((point, j) => curve(route[j], point, 0, sample).slice(j ? 1 : 0));
      } else if (
        programmingApproach &&
        prior.id === matlabRoute.certifications &&
        cp.id === matlabRoute.last &&
        !bridge
      ) {
        // Depart from the outside of the Certifications court, so the two
        // paths never merge and leave the court at the end of a shared spur.
        const outerX = Math.max(start[0], end[0]) + 11;
        const corners: Point3[] = [
          start,
          [outerX, sample(outerX, start[2], 0), start[2]],
          [outerX, sample(outerX, end[2], 0), end[2]],
          end,
        ];
        points = corners
          .slice(1)
          .flatMap((corner, index) =>
            curve(corners[index], corner, 0, sample).slice(index ? 1 : 0),
          );
      } else {
        const roadSeed = isCs
          ? csRoadSeeds[cp.id] ?? cp.id.replace(/^programming-cs-/, "programming-")
          : cp.id;
        points = curve(
          start,
          end,
          (noise(hashText(roadSeed)) - 0.5) * (bridge ? 16 : 9),
          sample,
        );
      }
      paths.push({
        id: `${parent}--${cp.id}`,
        from: parent,
        to: cp === examTopic ? castleApproach : cp.id,
        regionIndex: cp.regionIndex,
        kind: bridge ? "bridge" : tunnel ? "tunnel" : "road",
        points,
      });
    });
  });
  if (examTopic && bridgeFoot) {
    const entrance = topicEntrance(examTopic);
    paths.push({
      id: "final-exam-approach",
      from: castleApproach,
      to: examTopic.id,
      regionIndex: examTopic.regionIndex,
      kind: "bridge",
      points: curve(
        bridgeFoot,
        entrance,
        4,
        (_x, _z, t) =>
          bridgeFoot[1] +
          (entrance[1] - bridgeFoot[1]) * t +
          Math.sin(t * Math.PI) * 2,
      ),
    });
  } else if (last && gate)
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
    minX: Math.min(gate ? gate[0] - 14 : Infinity, ...regions.map((r) => r.center[0] - r.radius)),
    maxX: Math.max(gate ? gate[0] + 14 : -Infinity, ...regions.map((r) => r.center[0] + r.radius)),
    minZ: Math.min(gate ? gate[2] - 14 : Infinity, ...regions.map((r) => r.center[2] - r.radius)),
    maxZ: Math.max(gate ? gate[2] + 14 : -Infinity, ...regions.map((r) => r.center[2] + r.radius)),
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
        ascent ? (members[0].center[1] + members.at(-1)!.center[1]) / 2 : 8,
        (bounds.minZ + bounds.maxZ) / 2,
      ],
      accent: members[0]?.accent ?? "#b4d2ff",
    };
  });
  const roads = courtyardPaths(paths, checkpoints, regions);
  let addedRoadStop = false;
  for (const region of regions) {
    let addedToRegion = false;
    for (const level of region.levels) {
      const stop = assignmentRouteStop(level);
      if (!stop) continue;
      const pathIndex = roads.findIndex((road) => road.from === stop.afterLevelId && road.kind === "road");
      const path = roads[pathIndex];
      const neighbor = region.checkpoints[0] ?? checkpoints[0];
      // Edited curricula may no longer have the original road segment.
      const start = neighbor ? topicEntrance(neighbor) : region.center;
      const index = path ? Math.max(1, Math.min(path.points.length - 2, Math.round((path.points.length - 1) * stop.point))) : 0;
      const entrance: Point3 = path ? path.points[index] : [start[0] + stop.number * 10, start[1], start[2] + 8];
      const dx = path ? path.points[index + 1][0] - path.points[index - 1][0] : 0;
      const dz = path ? path.points[index + 1][2] - path.points[index - 1][2] : 1;
      const distance = Math.hypot(dx, dz) || 1;
      const x = entrance[0] + 6.8 * stop.side * dz / distance;
      const z = entrance[2] - 6.8 * stop.side * dx / distance;
      const checkpoint: WorldCheckpoint = {
        id: level.id, level, regionIndex: region.index, entrance,
        position: [x, entrance[1], z],
        rotation: Math.atan2(entrance[0] - x, entrance[2] - z),
      };
      if (path) {
        roads.splice(pathIndex, 1,
          { ...path, id: `${path.from}--${level.id}`, to: level.id, points: path.points.slice(0, index + 1) },
          { ...path, id: `${level.id}--${path.to}`, from: level.id, points: path.points.slice(index) },
        );
      } else if (neighbor) {
        roads.push({
          id: `${neighbor.id}--${level.id}`, from: neighbor.id, to: level.id,
          regionIndex: region.index, kind: "road", points: [start, entrance],
        });
      }
      region.checkpoints.push(checkpoint);
      checkpoints.push(checkpoint);
      addedToRegion = true;
    }
    if (addedToRegion) {
      region.checkpoints.sort((a, b) => a.level.order - b.level.order);
      addedRoadStop = true;
    }
  }
  if (addedRoadStop) checkpoints.sort((a, b) => a.level.order - b.level.order);
  return {
    faculties,
    territories,
    regions,
    checkpoints,
    paths: roads,
    gate,
    ...(examTopic ? { examTopicId: examTopic.id } : {}),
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
