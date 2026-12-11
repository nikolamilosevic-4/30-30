import type { Point3 } from "./world-layout";
export const smoothStep = (t: number) => {
  const p = Math.max(0, Math.min(1, t));
  return p * p * p * (p * (p * 6 - 15) + 10);
};
export function flightDuration(from: Point3, to: Point3) {
  return Math.min(
    1.9,
    Math.max(
      0.85,
      0.85 +
        Math.log1p(
          Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
        ) *
          0.12,
    ),
  );
}
export function flightPosition(
  from: Point3,
  to: Point3,
  t: number,
  clearance: number,
): Point3 {
  const p = Math.max(0, Math.min(1, t));
  // Lift, direct flight, then descent. No dependency on roads or intermediate topics.
  const horizontal = smoothStep((p - 0.24) / 0.52),
    lift = smoothStep(p / 0.24),
    land = smoothStep((p - 0.76) / 0.24);
  const altitude = Math.max(from[1], to[1]) + clearance;
  const y =
    p < 0.5
      ? from[1] + (altitude - from[1]) * lift
      : altitude + (to[1] - altitude) * land;
  return [
    from[0] + (to[0] - from[0]) * horizontal,
    y,
    from[2] + (to[2] - from[2]) * horizontal,
  ];
}
