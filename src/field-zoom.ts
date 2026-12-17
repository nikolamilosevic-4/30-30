import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";
import type { WorldLayout } from "./world-layout";
import { TOUCHPAD_ZOOM, WHEEL_RATE } from "./interaction";

// Budget three modest 60 CSS-pixel two-finger sweeps. Pinches enter the
// same logarithmic coordinate system through the wheel/gesture adapter.
const travel = 3 * 60 * WHEEL_RATE * TOUCHPAD_ZOOM.scroll;

export function fieldSamples(layout: WorldLayout, index: number) {
  const field = layout.regions[index];
  const points: Vector3[] = [];
  const include = (p: number[], width: number, height: number) => {
    for (const x of [-width, width])
      for (const z of [-width, width]) {
        points.push(
          new Vector3(p[0] + x, p[1], p[2] + z),
          new Vector3(p[0] + x, p[1] + height, p[2] + z),
        );
      }
  };
  for (const cp of field.checkpoints) include(cp.position, 5, 12);
  for (const site of layout.outposts ?? [])
    if (site.regionIndex === index) include(site.center, 13, 24);
  if (layout.gate && index === layout.regions.length - 1)
    include(layout.gate, 15, 28);
  const stops = new Set(field.checkpoints.map((cp) => cp.id));
  for (const hub of layout.outposts ?? [])
    if (hub.regionIndex === index) stops.add(hub.id);
  if (index === layout.regions.length - 1) stops.add("$exam");
  for (const path of layout.paths) {
    if (path.kind !== "bridge") {
      if (path.regionIndex === index)
        for (const p of path.points) points.push(new Vector3(...p));
      continue;
    }
    const leaving = stops.has(path.from);
    const arriving = stops.has(path.to);
    if (!leaving && !arriving) continue;
    // Include both ends of local bridges. For inter-lesson crossings, frame
    // this field's landing and the span leaving its edge, not the next field.
    const landing = path.points[leaving ? 0 : path.points.length - 1];
    if (!landing) continue;
    for (const p of path.points) {
      if ((leaving && arriving) || path.id === "final-exam-approach" ||
          Math.hypot(p[0]-field.center[0], p[2]-field.center[2]) <= field.radius + 12 ||
          Math.hypot(p[0]-landing[0], p[2]-landing[2]) <= 20)
        include(p, 2, 2);
    }
  }
  // Keep the near shoreline in frame even when all buildings are inland.
  for (let i = 0; i < 32; i++) {
    const x = Math.cos((i * Math.PI) / 16),
      z = Math.sin((i * Math.PI) / 16);
    const r =
      field.radius *
      (field.biome.form === "maze"
        ? 1 / Math.max(Math.abs(x), Math.abs(z))
        : 1.06);
    points.push(new Vector3(...field.center).add(new Vector3(x * r, 0, z * r)));
  }
  return points;
}

export function fieldZoom(
  layout: WorldLayout,
  index: number,
  camera: PerspectiveCamera,
  target: Vector3,
  limit: number,
  view = { left: -0.72, right: 0.72, bottom: -0.73, top: 0.73 },
) {
  const field = layout.regions[index];
  if (!field) return null;
  const start = target.clone();
  const center = new Vector3(...field.center).add(new Vector3(0, 4, 0));
  const offset = new Spherical().setFromVector3(
    camera.position.clone().sub(start),
  );
  const initial = offset.radius;
  // A deliberately panned or distant view stays under manual control.
  if (
    start.distanceTo(center) > field.radius + 65 ||
    initial > field.radius * 2.7
  )
    return null;
  const pitch = Math.min(offset.phi, Math.PI * 0.19);
  const normal = new Vector3().setFromSphericalCoords(1, pitch, offset.theta);
  const right = new Vector3().crossVectors(camera.up, normal).normalize();
  const up = new Vector3().crossVectors(normal, right);
  const halfHeight = Math.tan(MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  // For a projected point (x,y,z) and orbit distance d, its horizontal
  // coordinate is (x - shift) / ((d - z) * tan(horizontal FOV / 2)).
  // Intersect the permitted shifts for all points, on both axes. This fits
  // asymmetric routes without centering a hub under the toolbar or dock.
  const samples = fieldSamples(layout, index).map(p => p.sub(center));
  function bounds(axis: Vector3, low: number, high: number) {
    let lower = -Infinity, upper = Infinity;
    for (const point of samples) {
      const z = point.dot(normal), x = point.dot(axis);
      lower = Math.max(lower, x + z * high);
      upper = Math.min(upper, x + z * low);
    }
    return {
      distance: (lower - upper) / (high - low),
      shift: (d: number) => (lower + upper - d * (high + low)) / 2,
    };
  }
  const halfWidth = halfHeight * camera.aspect;
  const x = bounds(right, view.left * halfWidth, view.right * halfWidth);
  const y = bounds(up, view.bottom * halfHeight, view.top * halfHeight);
  const fit = Math.min(limit, Math.max(x.distance, y.distance) * 1.035);
  center.addScaledVector(right, x.shift(fit)).addScaledVector(up, y.shift(fit));
  if (fit <= initial * 1.25) return null;
  const span = Math.log(fit / initial);
  // Transform both ways to make an equal reverse gesture return to the
  // starting framing. Ease off beyond the field so inertia doesn't overshoot.
  const budget = Math.min(travel, span / 0.8);
  const logToInput = (x: number) =>
    x < 0 ? x : x < span ? (x * budget) / span : budget + (x - span) * 2.5;
  const inputToLog = (u: number) =>
    u < 0 ? u : u < budget ? (u * span) / budget : span + (u - budget) / 2.5;
  return {
    initial,
    fit,
    advance(distance: number, pixels: number) {
      return (
        initial *
        Math.exp(
          inputToLog(
            logToInput(Math.log(distance / initial)) + pixels * WHEEL_RATE,
          ),
        )
      );
    },
    apply(distance: number) {
      const t = MathUtils.smoothstep(Math.log(distance / initial), 0, span);
      target.lerpVectors(start, center, t);
      camera.position
        .setFromSphericalCoords(
          distance,
          MathUtils.lerp(offset.phi, pitch, t),
          offset.theta,
        )
        .add(target);
    },
  };
}
