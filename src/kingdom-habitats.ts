import {
  noise,
  shorelineRadius,
  type Point3,
  type RegionTerrain,
} from "./world-layout";

type Grove = "oak" | "fir" | "palm" | "mangrove" | "blossom";
type Habitat = {
  name: string;
  turf: string;
  sunlit: string;
  stone: string;
  canopy: string[];
  grove: Grove[];
  density: number;
  relief: number;
  water: "falls" | "pool" | null;
};

// Scenic habitat names are independent of presentation titles and IDs.
const habitats: Habitat[] = [
  {
    name: "Woodland clearing",
    turf: "#4c782f",
    sunlit: "#a6bd43",
    stone: "#736252",
    canopy: ["#316b34", "#579732", "#779939", "#afad3f"],
    grove: ["oak", "oak", "blossom"],
    density: 1.15,
    relief: 0.63,
    water: "falls",
  },
  {
    name: "Wildflower meadow",
    turf: "#739c3b",
    sunlit: "#cfc963",
    stone: "#8c8063",
    canopy: ["#4c873c", "#94ae48", "#da9288"],
    grove: ["oak", "blossom"],
    density: 0.45,
    relief: 0.32,
    water: "pool",
  },
  {
    name: "Reedwater marsh",
    turf: "#477b4d",
    sunlit: "#9dad4d",
    stone: "#627765",
    canopy: ["#39784b", "#609d45", "#83944d"],
    grove: ["mangrove", "oak"],
    density: 0.7,
    relief: 0.25,
    water: "pool",
  },
  {
    name: "Canopy ravine",
    turf: "#36764f",
    sunlit: "#75a54f",
    stone: "#645e59",
    canopy: ["#2f6948", "#3e8852", "#779e4d"],
    grove: ["palm", "oak", "palm"],
    density: 1.2,
    relief: 0.82,
    water: "falls",
  },
  {
    name: "Copperwood slopes",
    turf: "#7b853d",
    sunlit: "#c4ab55",
    stone: "#946e59",
    canopy: ["#ad6831", "#d59637", "#747c3c"],
    grove: ["oak", "blossom", "fir"],
    density: 0.78,
    relief: 0.56,
    water: null,
  },
  {
    name: "Sunstone grassland",
    turf: "#8e9845",
    sunlit: "#d0bc62",
    stone: "#a07652",
    canopy: ["#75943b", "#a9aa48", "#56783a"],
    grove: ["oak", "palm"],
    density: 0.46,
    relief: 0.51,
    water: null,
  },
  {
    name: "Alpine basin",
    turf: "#50784a",
    sunlit: "#9dba7a",
    stone: "#747881",
    canopy: ["#315d50", "#487759", "#7b9667"],
    grove: ["fir", "fir", "oak"],
    density: 0.92,
    relief: 1.34,
    water: "falls",
  },
  {
    name: "River delta",
    turf: "#4f864f",
    sunlit: "#a3bf69",
    stone: "#737957",
    canopy: ["#43854d", "#73a044", "#98a755"],
    grove: ["mangrove", "mangrove", "oak"],
    density: 0.8,
    relief: 0.38,
    water: "pool",
  },
  {
    name: "Mosswood",
    turf: "#407346",
    sunlit: "#86a450",
    stone: "#686653",
    canopy: ["#316744", "#458641", "#7d9d4d"],
    grove: ["oak", "fir", "blossom"],
    density: 1.16,
    relief: 0.83,
    water: null,
  },
  {
    name: "Cloud forest",
    turf: "#477e53",
    sunlit: "#9ab676",
    stone: "#7b8179",
    canopy: ["#31744d", "#5a995b", "#9eac66"],
    grove: ["fir", "oak", "palm"],
    density: 1.05,
    relief: 1.05,
    water: "falls",
  },
];

export function habitatFor(region: Pick<RegionTerrain, "id" | "index">) {
  return region.id.startsWith("bridging-fbn-")
    ? habitats[region.index % habitats.length]
    : undefined;
}

export type Watercourse = {
  center: Point3;
  radius: number;
  direction: [number, number];
  reach: number;
  drop: number;
  width: number;
  waterfall: boolean;
};

export function waterCoordinates(water: Watercourse, x: number, z: number) {
  const [dx, dz] = water.direction;
  const u = x - water.center[0];
  const v = z - water.center[2];
  return { along: u * dx + v * dz, across: v * dx - u * dz };
}

export function streamCenter(water: Watercourse, along: number) {
  return Math.sin((along / water.reach) * Math.PI) * 2.4;
}

export function streamHeight(water: Watercourse, along: number) {
  return (
    water.center[1] -
    (Math.max(0, along - water.radius * 0.8) /
      (water.reach - water.radius * 0.8)) *
      water.drop
  );
}

export function poolRadius(water: Watercourse, angle: number) {
  return (
    water.radius * (1 + 0.08 * Math.cos(angle * 3) + 0.04 * Math.sin(angle * 5))
  );
}

export function chooseWatercourse(
  region: RegionTerrain,
  clearance: (x: number, z: number) => number,
  height: (x: number, z: number) => number,
): Watercourse | undefined {
  const habitat = habitatFor(region);
  if (!habitat?.water) return;
  const waterfall = habitat.water === "falls";
  let best: Watercourse | undefined;
  let bestScore = -Infinity;
  for (let i = 0; i < 48; i++) {
    const angle = 0.86 + (i * Math.PI) / 24;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const edge =
      shorelineRadius(region, angle) *
      (1 + 0.018 * Math.sin(angle * 13 + region.seed));
    const distance = edge * (waterfall ? 0.65 : 0.62);
    const x = region.center[0] + distance * dx;
    const z = region.center[2] + distance * dz;
    const reach = edge - distance;
    const free = clearance(x, z);
    const radius = Math.min(13.6, reach - 3.8, (free - 7) * 0.64);
    if (radius < 5) continue;
    const lipClearance = clearance(x + dx * reach, z + dz * reach);
    const bendClearance = clearance(
      x + dx * reach * 0.68 - dz * 2,
      z + dz * reach * 0.68 + dx * 2,
    );
    if (waterfall && Math.min(bendClearance, lipClearance) < 9) continue;
    const slope = Math.max(
      0,
      height(x, z) - height(x + dx * reach, z + dz * reach),
    );
    // Prefer well-lit banks near the foreground. Preserve the whole approach corridor.
    const score =
      radius * 2 +
      dz * 3 +
      dx * 1.6 +
      (waterfall ? Math.min(slope, 8) * 0.4 : 0);
    if (score <= bestScore) continue;
    bestScore = score;
    best = {
      center: [x, Math.max(3, height(x, z) - 0.9), z],
      radius,
      direction: [dx, dz],
      reach,
      width: Math.min(3.2, radius * 0.3),
      waterfall,
      drop: waterfall ? Math.max(0.9, Math.min(6.5, slope * 0.67)) : 0,
    };
  }
  return best;
}

export function waterBed(
  water: Watercourse,
  x: number,
  z: number,
  height: number,
) {
  const { along, across } = waterCoordinates(water, x, z);
  const d = Math.hypot(along, across);
  const edge = poolRadius(water, Math.atan2(across, along));
  const pool = (d - edge) * 0.58 - 0.38;
  const stream =
    Math.max(
      Math.abs(across - streamCenter(water, along)) - water.width,
      -along,
      along - water.reach - 2,
    ) *
      0.78 -
    0.32;
  const poolWeight = Math.max(0, Math.min(1, (edge + 5 - d) / 4));
  let y = height;
  if (poolWeight > 0) {
    const bed = water.center[1] + Math.max(-3.4, pool);
    y = bed * poolWeight + y * (1 - poolWeight);
  }
  if (water.waterfall && stream < 2.8) {
    const t = Math.max(0, Math.min(1, (2.8 - stream) / 2.8));
    y += (streamHeight(water, along) + Math.max(-1.6, stream) - y) * t;
  }
  return y;
}

export function habitatNoise(x: number, z: number) {
  return (
    Math.sin(x * 0.096 + Math.sin(z * 0.13) * 1.7) *
    Math.cos(z * 0.105 + Math.sin(x * 0.09) * 1.3)
  );
}

export function seededPoint(seed: number, index: number, scale: number) {
  const angle = noise(seed + index * 3) * Math.PI * 2;
  const radius = Math.sqrt(noise(seed + index * 3 + 1)) * scale;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
}
