import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Group, Raycaster, Vector3 } from "three";
import { firstVisibleSurface } from "./interaction";
let labelSequence = 0;
export const SceneLabelRoot = createContext<
  RefObject<HTMLDivElement | null> | undefined
>(undefined);
export function SceneLabel({
  keepInView = false,
  ...props
}: ComponentProps<typeof Html> & { keepInView?: boolean }) {
  const portal = useContext(SceneLabelRoot);
  const anchor = useRef<Group>(null);
  const content = useRef<HTMLDivElement>(null);
  const projected = useRef(new Vector3());
  const schedule = useRef({ slot: labelSequence++, last: -1 });
  const [hidden, setHidden] = useState(false);
  const ray = useRef(new Raycaster());
  const { camera, scene } = useThree();
  const occludedNow = () => {
    if (!anchor.current) return true;
    const delta = anchor.current
      .getWorldPosition(new Vector3())
      .sub(camera.position);
    ray.current.near = camera.near;
    ray.current.far = Math.max(0, delta.length() - 0.6);
    ray.current.set(camera.position, delta.normalize());
    return !!firstVisibleSurface(ray.current, scene.children);
  };
  const previous = useRef({
    camera: new Vector3(Infinity, Infinity, Infinity),
    anchor: new Vector3(),
  });
  useFrame(({ camera, scene, clock }) => {
    const tick = Math.floor(clock.elapsedTime * 12);
    if (
      !anchor.current ||
      schedule.current.last === tick ||
      tick % 3 !== schedule.current.slot % 3
    )
      return;
    schedule.current.last = tick;
    const position = anchor.current.getWorldPosition(new Vector3());
    if (
      previous.current.camera.distanceToSquared(camera.position) < 0.00001 &&
      previous.current.anchor.distanceToSquared(position) < 0.00001
    )
      return;
    previous.current.camera.copy(camera.position);
    previous.current.anchor.copy(position);
    const delta = position.sub(camera.position),
      length = delta.length();
    ray.current.set(camera.position, delta.normalize());
    ray.current.near = camera.near;
    ray.current.far = Math.max(0, length - 0.6);
    const obscured = !!firstVisibleSurface(ray.current, scene.children);
    setHidden(obscured);
  });
  return (
    <group ref={anchor} position={props.position}>
      <Html
        {...props}
        ref={content}
        calculatePosition={
          keepInView
            ? (object, camera, size) => {
                const p = object
                  .getWorldPosition(projected.current)
                  .project(camera);
                const width = content.current?.offsetWidth || 226;
                const height = content.current?.offsetHeight || 100;
                const left = width / 2 + 12,
                  right = size.width - left;
                const top = (size.width < 700 ? 164 : 78) + height / 2;
                const bottom = size.height - height / 2 - 112;
                return [
                  Math.max(left, Math.min(right, ((p.x + 1) * size.width) / 2)),
                  Math.max(
                    Math.min(top, bottom),
                    Math.min(bottom, ((1 - p.y) * size.height) / 2),
                  ),
                ];
              }
            : props.calculatePosition
        }
        position={[0, 0, 0]}
        style={{ ...props.style, visibility: hidden ? "hidden" : "visible" }}
        portal={portal as RefObject<HTMLElement>}
        zIndexRange={props.zIndexRange ?? [20, 1]}
      >
        <div
          style={{ display: "contents" }}
          onPointerOverCapture={(event) => {
            if (occludedNow()) {
              event.stopPropagation();
              setHidden(true);
            }
          }}
          onClickCapture={(event) => {
            if (occludedNow()) {
              event.preventDefault();
              event.stopPropagation();
              setHidden(true);
            }
          }}
        >
          {props.children}
        </div>
      </Html>
    </group>
  );
}
