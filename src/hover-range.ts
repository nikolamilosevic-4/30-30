import {
  distance,
  surfaceRadius,
  topicEntrance,
  type Point3,
  type WorldLayout,
} from "./world-layout";

// A normal stop plus its diagonal neighbours, even where the topic layout
// is sparse or staggered. A single isolated stop uses the field size alone.
function localRange(entrances: Point3[], radius: number) {
  const spacing = entrances
    .map((p) => {
      let nearest = Infinity;
      for (const q of entrances) {
        if (p !== q) nearest = Math.min(nearest, distance(p, q));
      }
      return nearest;
    })
    .sort((a, b) => a - b);
  const typical = spacing[Math.floor(spacing.length / 2)] ?? Infinity;
  return Math.min(radius * 0.75, typical * 1.5);
}

const planar = (p: Point3, center: Point3) =>
  Math.hypot(p[0] - center[0], p[2] - center[2]);

/** Index the physical layout once. Selection and camera focus can both be
 * several fields ahead of the traveler and must never grant a preview. */
export function buildHoverRange(layout: WorldLayout) {
  const destinations = new Map<string, (position: Point3) => boolean>();
  for (const region of layout.regions) {
    const hub = layout.outposts?.find((o) => o.regionIndex === region.index);
    const approach = layout.paths.find(
      (p) => p.hubApproach && p.regionIndex === region.index,
    );
    const gate = region === layout.regions.at(-1) ? layout.gate : undefined;
    const entrances = region.checkpoints.map(topicEntrance);
    const reach = localRange(
      entrances.filter(
        (_, i) => region.checkpoints[i].id !== layout.examTopicId,
      ),
      region.radius,
    );

    const inside = (p: Point3) => {
      const angle = Math.atan2(
        p[2] - region.center[2],
        p[0] - region.center[0],
      );
      if (planar(p, region.center) <= surfaceRadius(region, angle)) return true;
      // These walkable landings extend beyond the shoreline. The bridge
      // between lessons does not belong to either field.
      if (hub && planar(p, hub.center) < 13.5) return true;
      if (gate && planar(p, gate) < 9) return true;
      return approach?.points.some((q) => distance(p, q) <= 2.25) ?? false;
    };
    const register = (id: string, entrance: Point3) =>
      destinations.set(id, (p) => distance(p, entrance) <= reach && inside(p));
    region.checkpoints.forEach((cp, i) => register(cp.id, entrances[i]));
    if (hub) register(hub.id, hub.position);
    if (gate && !layout.examTopicId) register("$exam", gate);
  }
  return (id: string, position: Point3) =>
    destinations.get(id)?.(position) ?? false;
}
