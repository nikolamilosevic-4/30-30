import { readingBefore } from "./mandatory-readings";
import {
  surfaceRadius,
  topicEntrance,
  terrainHeight,
  type WorldLayout,
  type Point3,
  type RegionTerrain,
  type WorldPath,
} from "./world-layout";

const gap = (p: Point3, q: Point3) => Math.hypot(p[0] - q[0], p[2] - q[2]);

// Fit the entrance onto the existing road. Test both sides against the
// original houses, adjacent bends, hub landings and the edge of this field.
function roadside(road: WorldPath, region: RegionTerrain, layout: WorldLayout) {
  const points = road.points;
  let best = -Infinity;
  let site: { index: number; entrance: Point3; position: Point3 } | undefined;
  const nearby = layout.paths.filter(
    (p) => p.regionIndex === region.index && p !== road,
  );
  for (let i = 1; i < points.length - 1; i++) {
    const entrance = points[i],
      a = points[i - 1],
      b = points[i + 1];
    const separation = Math.min(
      gap(entrance, points[0]),
      gap(entrance, points.at(-1)!),
    );
    if (separation < 8 || gap(a, b) < 0.01) continue;
    for (const side of [-1, 1]) {
      const offset = (side * 6.8) / gap(a, b);
      const x = entrance[0] + (b[2] - a[2]) * offset,
        z = entrance[2] - (b[0] - a[0]) * offset;
      const position: Point3 = [x, entrance[1], z];
      const edge =
        surfaceRadius(
          region,
          Math.atan2(z - region.center[2], x - region.center[0]),
        ) - gap(position, region.center);
      const clearance = Math.min(
        edge,
        ...region.checkpoints.flatMap((c) => [
          gap(position, c.position) - 5,
          gap(position, topicEntrance(c)) - 2,
        ]),
        ...(layout.outposts ?? []).map((o) => gap(position, o.center) - 15),
        ...nearby.flatMap((p) => p.points.map((q) => gap(position, q) - 1.5)),
      );
      const score =
        Math.min(12, clearance) +
        0.26 * separation -
        0.18 * Math.abs(entrance[1] - terrainHeight(region, x, z));
      if (score > best) {
        best = score;
        site = { index: i, entrance, position };
      }
    }
  }
  return site;
}

// Run after terrain and research hubs have their final coordinates. Do not
// change any field's topic count, switchbacks, placement seed or bridge.
export function withReadingHouses(base: WorldLayout): WorldLayout {
  if (!base.checkpoints.some((c) => readingBefore(c.level))) return base;
  const paths = base.paths.slice();
  const regions = base.regions.map((original) => {
    const region = { ...original, checkpoints: [...original.checkpoints] };
    for (const next of original.checkpoints) {
      const level = readingBefore(next.level);
      if (!level) continue;
      const id = level.id;
      const index = paths.findIndex(
        (p) =>
          p.kind === "road" &&
          p.to === next.id &&
          p.regionIndex === region.index,
      );
      const road = paths[index];
      let position: Point3, entrance: Point3;
      if (road) {
        const site = roadside(road, region, base);
        if (!site) continue;
        ({ position, entrance } = site);
        paths.splice(
          index,
          1,
          {
            ...road,
            id: road.from + "--" + id,
            to: id,
            points: road.points.slice(0, site.index + 1),
          },
          {
            ...road,
            id: id + "--" + next.id,
            from: id,
            points: road.points.slice(site.index),
          },
        );
      } else if (next === base.checkpoints[0]) {
        const end = topicEntrance(next);
        const x = next.position[0] + 16,
          z = next.position[2] - 5;
        position = [x, terrainHeight(region, x, z) + 0.65, z];
        entrance = [x, position[1], z + 6.8];
        paths.unshift({
          id: id + "--" + next.id,
          from: id,
          to: next.id,
          kind: "road",
          regionIndex: region.index,
          points: Array.from(
            { length: 17 },
            (_, i) =>
              entrance.map((v, k) => v + ((end[k] - v) * i) / 16) as Point3,
          ),
        });
      } else continue;
      region.checkpoints.splice(region.checkpoints.indexOf(next), 0, {
        id,
        level,
        position,
        entrance,
        regionIndex: region.index,
        rotation: Math.atan2(
          entrance[0] - position[0],
          entrance[2] - position[2],
        ),
      });
    }
    return region;
  });
  return {
    ...base,
    regions,
    paths,
    checkpoints: regions.flatMap((r) => r.checkpoints),
  };
}
