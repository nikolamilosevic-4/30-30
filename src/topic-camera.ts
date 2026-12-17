import { Vector3 } from "three";
import { topicEntrance, type WorldCheckpoint } from "./world-layout";

/** Frame the entrance court and the road in the direction of the next topic. */
export function topicCameraViews(
  current: WorldCheckpoint,
  next: WorldCheckpoint | undefined,
  aspect: number,
) {
  const entrance = new Vector3(...topicEntrance(current));
  const ahead = next
    ? new Vector3(...topicEntrance(next)).sub(entrance)
    : new Vector3();
  const span = Math.hypot(ahead.x, ahead.z);
  const look = entrance
    .clone()
    .addScaledVector(ahead, span ? Math.min(0.43, 24 / span) : 0);
  look.y += 3.8;
  const direction = span ? ahead.setY(0).normalize() : new Vector3(1, 0, 0);
  const side = new Vector3(-direction.z, 0, direction.x);
  // Favor the side facing the entrance so the house does not hide the explorer.
  if (side.z < 0) side.negate();
  const horizontal =
    (37 + Math.min(span, 56) * 0.4) * Math.max(1, 0.82 / aspect);
  const views = [
    side.clone().multiplyScalar(0.86).addScaledVector(direction, -0.5),
    new Vector3(0, 0, 1).addScaledVector(direction, -0.28),
    side.clone().negate().addScaledVector(direction, -0.45),
    direction.clone().negate(),
  ].map((view) =>
    view
      .normalize()
      .multiplyScalar(horizontal)
      .setY(horizontal * 0.76),
  );
  views.push(new Vector3(0, horizontal * 1.15, horizontal * 0.66));
  return { look, entrance, views };
}
