import { memo, useEffect, useMemo } from "react";
import type { BufferGeometry } from "three";
import { noise, type Point3, type RegionTerrain } from "./world-layout";
import { type LandscapeField, surfaceHeight } from "./landscape";
import { Scenery } from "./scenery-geometry";

export type GardenWall = {
  x: number;
  z: number;
  horizontal: boolean;
  edge: boolean;
};

// Carve one connected rectangular maze per lesson. The main and research
// routes remove additional walls, so exploration never requires solving it.
export function gardenPlan(region: RegionTerrain, field: LandscapeField) {
  const size = 7;
  const half = Math.floor((region.radius - 1) / size);
  const n = half * 2;
  const seed = region.seed;
  const tree = new Set<number>();
  const visited = new Set<number>();
  const stack = [Math.floor(noise(seed) * n * n)];
  const pair = (a: number, b: number) =>
    Math.min(a, b) * n * n + Math.max(a, b);
  let step = 0;
  while (stack.length) {
    const cell = stack.at(-1)!;
    visited.add(cell);
    const choices = [cell - n, cell + n];
    if (cell % n) choices.push(cell - 1);
    if (cell % n < n - 1) choices.push(cell + 1);
    const open = choices.filter((v) => v >= 0 && v < n * n && !visited.has(v));
    if (!open.length) {
      stack.pop();
      continue;
    }
    const next = open[Math.floor(noise(seed + 11 * ++step) * open.length)];
    tree.add(pair(cell, next));
    stack.push(next);
  }
  const walls: GardenWall[] = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j < n; j++)
      for (const horizontal of [true, false]) {
        const cell = horizontal ? i * n + j : j * n + i;
        const edge = i === 0 || i === n;
        if (!edge && tree.has(pair(cell, cell - (horizontal ? n : 1))))
          continue;
        const x =
          region.center[0] + (horizontal ? j + 0.5 - half : i - half) * size;
        const z =
          region.center[2] + (horizontal ? i - half : j + 0.5 - half) * size;
        // Keep an open plaza at each gate and a full-width lane at every fork.
        if (
          [-3.5, -1.75, 0, 1.75, 3.5].some((d) => {
            const px = x + (horizontal ? d : 0),
              pz = z + (horizontal ? 0 : d);
            return (
              field.clearance(px, pz) < 5.35 ||
              region.checkpoints.some(
                (c) => Math.hypot(px - c.position[0], pz - c.position[2]) < 7.7,
              )
            );
          })
        )
          continue;
        walls.push({ x, z, horizontal, edge });
      }
  return walls;
}

const districts = [
  ["#13515b", "#48857b"],
  ["#223764", "#45669a"],
  ["#4c3464", "#875f8f"],
  ["#124957", "#45928b"],
  ["#315047", "#6e9265"],
  ["#63354a", "#9c6267"],
  ["#105061", "#428290"],
  ["#262c57", "#705787"],
];
export const DecisionGarden = memo(function DecisionGarden({
  region,
  field,
  geometry,
}: {
  region: RegionTerrain;
  field: LandscapeField;
  geometry: BufferGeometry;
}) {
  const walls = useMemo(() => {
    const batch = new Scenery();
    const [base, cap] = districts[region.index % districts.length];
    const corners = new Map<string, Point3>();
    const ground = (x: number, z: number) =>
      surfaceHeight(geometry, region, x, z);
    for (const { x, z, horizontal, edge } of gardenPlan(region, field)) {
      const y = ground(x, z);
      const h = edge ? 3.35 : 2.45;
      const a = horizontal ? 0 : Math.PI / 2;
      batch.box(base, [x, y + h / 2 - 0.38, z], [7.08, h + 0.76, 1.67], a);
      batch.box(cap, [x, y + h, z], [7.1, 0.38, 1.87], a);
      batch.box("#efc57b", [x, y + h + 0.206, z], [7.1, 0.055, 0.16], a);
      for (const d of [-3.5, 3.5]) {
        const xx = x + (horizontal ? d : 0),
          zz = z + (horizontal ? 0 : d);
        const key = xx.toFixed(1) + "," + zz.toFixed(1);
        const point = corners.get(key);
        if (!point || point[1] < h) corners.set(key, [xx, h, zz]);
      }
    }
    for (const [x, h, z] of corners.values()) {
      const y = ground(x, z) + h;
      batch.box(base, [x, y - h / 2 - 0.11, z], [1.94, h + 0.72, 1.94]);
      batch.box("#d8ad67", [x, y + 0.28, z], [1.98, 0.12, 1.98]);
      batch.box(cap, [x, y + 0.42, z], [1.6, 0.19, 1.6]);
    }
    // A stepped band follows the four straight edges of the stone table.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      for (const [dy, width, depth, paint] of [
        [-1.6, 0.6, 1, base],
        [-2.2, 0.22, 1.35, "#c28f48"],
        [-3.2, 1.6, 1, base],
      ] as const) {
        const r = region.radius;
        batch.box(
          paint,
          [
            region.center[0] + Math.sin(a) * r,
            region.center[1] + dy,
            region.center[2] + Math.cos(a) * r,
          ],
          [r * 2 + depth, width, depth],
          a,
        );
      }
    }
    return batch.finish();
  }, [region, field, geometry]);
  useEffect(() => () => walls.dispose(), [walls]);
  return (
    <mesh
      name="decision-garden:labyrinth"
      geometry={walls}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial vertexColors roughness={0.71} />
    </mesh>
  );
});
