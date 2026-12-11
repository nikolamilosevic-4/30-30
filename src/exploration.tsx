import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  MOUSE,
  TOUCH,
} from "three";
import { AvatarModel } from "./avatar-model";
import { flightDuration, flightPosition } from "./flight";
import { walkingRoute, type TravelKind } from "./walking";
import {
  avatarEnvelope,
  EXPLORER_SCALE,
  MotionSurface,
} from "./motion-surface";
import {
  planSafeWalk,
  sampleSafeWalk,
  walkingSpeed,
  type SafeWalk,
} from "./safe-travel";
import { gestures, noPick } from "./interaction";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { Check } from "lucide-react";
import {
  isComplete,
  metrics,
  type Progress,
  type Settings,
  type World,
} from "./domain";
import { regionProgress } from "./regions";
import {
  distance,
  topicEntrance,
  type NavigationTelemetry,
  type Point3,
  type RegionTerrain,
  type ViewMode,
  type WorldCheckpoint,
  type WorldLayout,
} from "./world-layout";
import { Monument, Terrain, Trail } from "./terrain";
import { ArchitectureModel } from "./architecture";
import { StoneMaterial } from "./art-direction";
import { SceneLabel } from "./scene-label";
import { ResearchBuilding } from "./research-buildings";
import { FacultyLandmass } from "./cognitive-landmarks";
import { researchMetrics, type ResearchState } from "./research";

const NumberMarker = memo(function NumberMarker({
  value,
  color,
}: {
  value: number;
  color: string;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 96;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#142d32";
    ctx.beginPath();
    ctx.roundRect(4, 4, 120, 88, 24);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#f5f2d8";
    ctx.font = "bold 56px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(value).padStart(2, "0"), 64, 52);
    return new CanvasTexture(canvas);
  }, [value, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group position={[2.8, 1.15, 2.85]} rotation={[-0.22, 0.3, 0]}>
      <mesh position={[0, 0, -0.15]} castShadow>
        <boxGeometry args={[1.65, 1.32, 0.32]} />
        <StoneMaterial color="#b9ae8e" />
      </mesh>
      <mesh>
        <planeGeometry args={[1.4, 1.05]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} />
      </mesh>
    </group>
  );
});

const Checkpoint = memo(function Checkpoint({
  cp,
  order,
  complete,
  focused,
  showLabel,
  compact,
  lowDetail,
  accent,
  reduced,
  onLevel,
  onLearned,
  active,
  onHover,
  onLeave,
}: {
  cp: WorldCheckpoint;
  order: number;
  complete: boolean;
  focused: boolean;
  showLabel: boolean;
  compact: boolean;
  lowDetail: boolean;
  accent: string;
  reduced: boolean;
  onLevel: (id: string) => void;
  onLearned: (id: string, learned: boolean) => void;
  active: boolean;
  onHover: (id: string) => void;
  onLeave: (id: string) => void;
}) {
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const labelInside = useRef(false),
    labelElement = useRef<HTMLDivElement>(null);
  const [surfaceHovered, setSurfaceHovered] = useState(false),
    [labelHovered, setLabelHovered] = useState(false);
  const { gl } = useThree();
  const pointerType = useRef("");
  const enter = () => {
    if (exitTimer.current) clearTimeout(exitTimer.current);
    onHover(cp.id);
  };
  const leave = () => {
    if (labelInside.current) return;
    if (exitTimer.current) clearTimeout(exitTimer.current);
    exitTimer.current = setTimeout(() => {
      if (
        !labelInside.current &&
        !labelElement.current?.contains(document.activeElement)
      )
        onLeave(cp.id);
    }, 500);
  };
  useEffect(
    () => () => {
      if (exitTimer.current) clearTimeout(exitTimer.current);
    },
    [],
  );
  const group = useRef<Group>(null),
    burst = useRef<Mesh>(null),
    material = useRef<MeshBasicMaterial>(null),
    life = useRef(0);
  const previous = useRef(complete);
  useEffect(() => {
    if (complete && !previous.current) life.current = reduced ? 0 : 3;
    previous.current = complete;
  }, [complete, reduced]);
  useFrame((_, dt) => {
    const guard = gestures.get(gl.domElement);
    if (
      active &&
      guard &&
      ((guard.dragged && guard.origins.size > 0) ||
        performance.now() < guard.until)
    ) {
      onLeave(cp.id);
      setSurfaceHovered(false);
      setLabelHovered(false);
    }
    if (burst.current && material.current) {
      life.current = Math.max(0, life.current - dt);
      const t = 1 - life.current / 3;
      burst.current.visible = life.current > 0;
      burst.current.scale.setScalar(1 + t * 10);
      material.current.opacity = (1 - t) * 0.8;
    }
  });
  const color = complete ? "#a3efb1" : accent;
  return (
    <group
      ref={group}
      position={cp.position}
      name={`checkpoint:${cp.id}`}
      userData={{ checkpointId: cp.id, topicNumber: cp.level.order }}
      onClick={(e) => {
        e.stopPropagation();
        if (pointerType.current === "touch") enter();
        else onLevel(cp.id);
      }}
      onPointerDown={(e) => {
        pointerType.current = e.pointerType;
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
        setSurfaceHovered(true);
        enter();
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
        setSurfaceHovered(false);
        leave();
      }}
    >
      <ArchitectureModel
        order={order}
        variant={cp.level.order}
        simple={lowDetail}
        lit
      />
      <mesh position={[0, -0.5, 6.8]} receiveShadow name="topic-arrival-court">
        <cylinderGeometry args={[3, 3.3, 0.75, 40]} />
        <StoneMaterial color="#b9ae8e" />
      </mesh>
      <mesh position={[0, -0.42, 4.7]} receiveShadow>
        <boxGeometry args={[3.4, 0.55, 2.8]} />
        <StoneMaterial color="#b9ae8e" />
      </mesh>
      <mesh position={[-3.15, 1.1, 2.4]} castShadow>
        <boxGeometry args={[0.14, 2.4, 0.14]} />
        <meshStandardMaterial color="#746346" metalness={0.4} roughness={0.7} />
      </mesh>
      <mesh position={[-2.65, 1.75, 2.4]}>
        <boxGeometry args={[0.9, 0.7, 0.07]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.2}
        />
      </mesh>
      {(focused || surfaceHovered || labelHovered) && (
        <mesh
          raycast={noPick}
          position={[0, -0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[3.85, 3.98, 64]} />
          <meshBasicMaterial color="#f0d7a2" />
        </mesh>
      )}
      <mesh
        ref={burst}
        raycast={noPick}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.1, 0]}
        visible={false}
      >
        <ringGeometry args={[3.8, 4.1, 64]} />
        <meshBasicMaterial
          ref={material}
          color={color}
          transparent
          depthWrite={false}
        />
      </mesh>
      <NumberMarker value={cp.level.order} color={color} />
      {(showLabel || focused || active) && (
        <SceneLabel
          center
          keepInView={active || focused}
          position={[0, 8.8, -1.5]}
          zIndexRange={active ? [35, 30] : focused ? [25, 20] : [18, 1]}
        >
          <div
            ref={labelElement}
            data-checkpoint-label={cp.id}
            data-scene-ui
            data-no-world-keys
            className={`topic-label ${compact && !active && !focused ? "compact" : ""} ${complete ? "complete" : "active"} ${focused ? "focused" : ""} ${active || focused ? "expanded" : ""}`}
            onPointerDown={(e) => {
              pointerType.current = e.pointerType;
              e.stopPropagation();
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerEnter={() => {
              labelInside.current = true;
              setLabelHovered(true);
              enter();
            }}
            onPointerLeave={() => {
              labelInside.current = false;
              setLabelHovered(false);
              leave();
            }}
            onFocus={enter}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) leave();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onLeave(cp.id);
            }}
          >
            <button
              type="button"
              className="topic-label-title"
              aria-label={`Topic ${cp.level.order}: ${cp.level.title}${complete ? ", completed" : ", available"}`}
              onClick={(e) => {
                if (e.detail && pointerType.current === "touch") enter();
                else onLevel(cp.id);
              }}
            >
              <span className="topic-label-number">
                {complete ? <Check size={12} /> : "✦"}{" "}
                {String(cp.level.order).padStart(2, "0")}
              </span>
              <span className="topic-label-name">{cp.level.title}</span>
            </button>
            {(active || focused) && (
              <div className="topic-quick-actions">
                <button type="button" onClick={() => onLevel(cp.id)}>
                  Open Topic
                </button>
                <button
                  type="button"
                  onClick={() => onLearned(cp.id, !complete)}
                >
                  {complete ? "Mark as Unlearned" : "Mark as Learned"}
                </button>
              </div>
            )}
          </div>
        </SceneLabel>
      )}
    </group>
  );
});

function RegionCompletion({
  region,
  unlocked,
  reduced,
}: {
  region: RegionTerrain;
  unlocked: boolean;
  reduced: boolean;
}) {
  const ring = useRef<Mesh>(null),
    material = useRef<MeshBasicMaterial>(null),
    life = useRef(0),
    previous = useRef(unlocked);
  useEffect(() => {
    if (unlocked && !previous.current && !reduced) life.current = 4;
    previous.current = unlocked;
  }, [unlocked, reduced]);
  useFrame((_, dt) => {
    if (!ring.current || !material.current) return;
    life.current = Math.max(0, life.current - dt);
    const t = 1 - life.current / 4;
    ring.current.visible = life.current > 0;
    ring.current.scale.setScalar(0.7 + t * 0.6);
    material.current.opacity = (1 - t) * 0.7;
  });
  return (
    <mesh
      ref={ring}
      raycast={noPick}
      visible={false}
      position={[
        region.center[0],
        region.center[1] + region.biome.relief + 2,
        region.center[2],
      ]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <ringGeometry args={[region.radius * 0.94, region.radius, 72]} />
      <meshBasicMaterial
        ref={material}
        color={region.biome.accent}
        transparent
        depthWrite={false}
        side={2}
      />
    </mesh>
  );
}

function Traveler({
  layout,
  initialId,
  targetId,
  travelKind,
  travelCommand,
  progress,
  world,
  telemetry,
  reduced,
  avatarId,
}: {
  layout: WorldLayout;
  initialId: string;
  targetId: string | null;
  travelKind: TravelKind;
  travelCommand: number;
  progress: Progress;
  world: World;
  telemetry: RefObject<NavigationTelemetry>;
  reduced: boolean;
  avatarId: string;
}) {
  const { scene } = useThree();
  const envelope = useMemo(() => avatarEnvelope(avatarId), [avatarId]);
  const resolve = (id: string) =>
    (layout.checkpoints.find((c) => c.id === id)
      ? topicEntrance(layout.checkpoints.find((c) => c.id === id)!)
      : undefined) ??
    layout.outposts?.find((o) => o.id === id)?.position ??
    (id === "$exam" ? layout.gate : undefined);
  const initial = useRef<Point3>(resolve(initialId) ?? layout.gate),
    body = useRef<Group>(null),
    model = useRef<Group>(null);
  const destination = useRef(initialId),
    flight = useRef<{
      from: Point3;
      to: Point3;
      start: number;
      duration: number;
      clearance: number;
    } | null>(null);
  const [flying, setFlying] = useState(false),
    [walking, setWalking] = useState(false),
    [jumping, setJumping] = useState(false);
  const walk = useRef<(SafeWalk & { traveled: number; speed: number }) | null>(
    null,
  );
  const lastCommand = useRef("");
  useEffect(() => {
    const surface = new MotionSurface(scene, layout);
    const arrival = surface.arrival(initialId, envelope);
    if (arrival) initial.current = arrival;
    body.current?.position.set(...initial.current);
    telemetry.current.position = [...initial.current];
    telemetry.current.arrivedId = initialId;
  }, [initialId, telemetry, scene, layout, envelope]);
  useEffect(() => {
    const key = `${travelCommand}:${travelKind}:${targetId}`;
    if (!targetId || key === lastCommand.current) return;
    if (targetId === "$exam" && metrics(world, progress).percent !== 100)
      return;
    const surface = new MotionSurface(scene, layout);
    const to = surface.arrival(targetId, envelope);
    if (!to) return;
    lastCommand.current = key;
    const from = [...telemetry.current.position] as Point3;
    flight.current = null;
    walk.current = null;
    setFlying(false);
    setWalking(false);
    setJumping(false);
    destination.current = targetId;
    if (new Vector3(...from).distanceTo(new Vector3(...to)) < 0.05) {
      telemetry.current.arrivedId = targetId;
      telemetry.current.moving = false;
      telemetry.current.motion = "idle";
      return;
    }
    if (travelKind === "walk") {
      const path = planSafeWalk(
        walkingRoute(layout, from, targetId),
        to,
        surface,
        envelope,
      );
      if (path) {
        walk.current = { ...path, traveled: 0, speed: 0 };
        setWalking(true);
        telemetry.current.moving = true;
        telemetry.current.motion = "walk";
        return;
      }
      // If a future imported landscape has no walkable corridor, clear it by
      // levitation instead of falling through geometry or stranding the player.
    }
    flight.current = {
      from,
      to: [...to],
      start: performance.now(),
      duration: flightDuration(from, to),
      clearance: Math.max(7, surface.flightClearance(from, to, envelope)),
    };
    destination.current = targetId;
    setFlying(true);
    telemetry.current.moving = true;
    telemetry.current.motion = "fly";
  }, [
    targetId,
    travelKind,
    travelCommand,
    layout,
    world,
    progress,
    telemetry,
    scene,
    envelope,
  ]);
  useFrame(({ clock }, dt) => {
    if (!body.current) return;
    const f = flight.current;
    const w = walk.current;
    if (w) {
      const state = sampleSafeWalk(w, w.traveled);
      w.speed = walkingSpeed(w.speed, state.bridge, Math.min(dt, 0.1));
      const arrivalSpeed = Math.min(
        w.speed,
        Math.max(1.5, (w.total - w.traveled) * 5),
      );
      w.traveled = reduced
        ? w.total
        : Math.min(w.total, w.traveled + arrivalSpeed * Math.min(dt, 0.1));
      const sample = sampleSafeWalk(w, w.traveled),
        p = sample.position,
        ahead = sampleSafeWalk(w, Math.min(w.total, w.traveled + 0.5)).position;
      telemetry.current.speed = arrivalSpeed;
      telemetry.current.jumping = sample.jumping;
      if (jumping !== sample.jumping) setJumping(sample.jumping);
      body.current.position.set(...p);
      if (Math.hypot(ahead[0] - p[0], ahead[2] - p[2]) > 0.001) {
        const angle =
          Math.atan2(ahead[0] - p[0], ahead[2] - p[2]) -
          body.current.rotation.y;
        body.current.rotation.y +=
          Math.atan2(Math.sin(angle), Math.cos(angle)) *
          (1 - Math.exp(-dt * 12));
      }
      if (w.traveled === w.total) {
        walk.current = null;
        setWalking(false);
        setJumping(false);
        telemetry.current.arrivedId = destination.current;
      }
    }
    if (f) {
      const t = reduced
        ? 1
        : Math.min(1, (performance.now() - f.start) / (f.duration * 1000));
      body.current.position.set(
        ...flightPosition(f.from, f.to, t, f.clearance),
      );
      const delta = new Vector3(...f.to).sub(new Vector3(...f.from));
      let angle = Math.atan2(delta.x, delta.z) - body.current.rotation.y;
      angle = Math.atan2(Math.sin(angle), Math.cos(angle));
      body.current.rotation.y += angle * (1 - Math.exp(-dt * 10));
      if (t === 1) {
        flight.current = null;
        setFlying(false);
        telemetry.current.arrivedId = destination.current;
      }
    }
    telemetry.current.position = body.current.position.toArray() as Point3;
    telemetry.current.moving = !!flight.current || !!walk.current;
    telemetry.current.motion = walk.current
      ? "walk"
      : flight.current
        ? "fly"
        : "idle";
    if (!walk.current) {
      telemetry.current.speed = 0;
      telemetry.current.jumping = false;
    }
    if (model.current) {
      model.current.position.y = reduced
        ? 0
        : walk.current
          ? Math.abs(Math.sin(clock.elapsedTime * 9)) * 0.07
          : Math.sin(clock.elapsedTime * 2.7) * (flight.current ? 0.05 : 0.025);
      model.current.rotation.x +=
        ((flight.current ? 0.08 : walk.current ? 0.025 : 0) -
          model.current.rotation.x) *
        (1 - Math.exp(-dt * 8));
      model.current.rotation.z =
        reduced || !walk.current ? 0 : Math.sin(clock.elapsedTime * 9) * 0.018;
    }
  });
  return (
    <group
      ref={body}
      position={initial.current}
      name="study-traveler"
      scale={EXPLORER_SCALE}
    >
      <group ref={model}>
        <AvatarModel
          avatarId={avatarId}
          flying={flying}
          walking={walking}
          jumping={jumping}
          reduced={reduced}
        />
      </group>
      <mesh
        raycast={noPick}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.05, 0]}
      >
        <ringGeometry args={[0.8, 0.87, 48]} />
        <meshBasicMaterial
          color="#d7e9ed"
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function Camera({
  panelsHidden,
  layout,
  mode,
  region,
  focusId,
  reset,
  tracking,
  onManual,
  reduced,
  telemetry,
  diagnostics,
}: {
  layout: WorldLayout;
  mode: ViewMode;
  region: number;
  focusId: string | null;
  reset: number;
  tracking: boolean;
  onManual: () => void;
  reduced: boolean;
  telemetry: RefObject<NavigationTelemetry>;
  diagnostics: RefObject<HTMLDivElement | null>;
  panelsHidden: boolean;
}) {
  const controls = useRef<OrbitImpl>(null),
    moving = useRef(true),
    following = useRef(false),
    { camera, size, scene, gl } = useThree();
  const cp = layout.checkpoints.find((c) => c.id === focusId),
    outpost = layout.outposts?.find((o) => o.id === focusId),
    r = layout.regions[Math.max(0, region)] ?? layout.regions[0],
    territory = layout.territories[r.territoryIndex],
    faculty = layout.faculties.find((f) => f.regionIndices.includes(r.index)),
    mobile = size.width < 700;
  const center = useMemo(() => {
    if (mode === "faculty" && faculty) return new Vector3(...faculty.center);
    if (mode === "territory" && territory)
      return new Vector3(...territory.center);
    if (mode === "atlas")
      return new Vector3(
        (layout.bounds.minX + layout.bounds.maxX) / 2,
        20,
        (layout.bounds.minZ + layout.bounds.maxZ) / 2,
      );
    if (mode === "explore" && focusId === "$exam")
      return new Vector3(...layout.gate).add(new Vector3(0, 5, 0));
    if (mode === "explore" && outpost)
      return new Vector3(...outpost.center).add(new Vector3(0, 5, 0));
    if (mode === "explore" && cp) return new Vector3(...cp.position);
    const regionCenter = new Vector3(...r.center);
    if (r.index === layout.regions.length - 1)
      regionCenter.lerp(new Vector3(...layout.gate), 0.12);
    return regionCenter;
  }, [mode, cp, r, layout, focusId, territory, faculty, outpost]);
  const worldExtent = Math.max(
    layout.bounds.maxX - layout.bounds.minX,
    layout.bounds.maxZ - layout.bounds.minZ,
  );
  const extent =
    mode === "faculty" && faculty
      ? Math.max(
          faculty.bounds.maxX - faculty.bounds.minX,
          faculty.bounds.maxZ - faculty.bounds.minZ,
        )
      : mode === "territory" && territory
        ? Math.max(
            territory.bounds.maxX - territory.bounds.minX,
            territory.bounds.maxZ - territory.bounds.minZ,
          )
        : worldExtent;
  const offset = useMemo(
    () =>
      mode === "atlas" || mode === "territory" || mode === "faculty"
        ? new Vector3(extent * 0.25, extent * 1.04, extent * 1.08)
        : mode === "region"
          ? new Vector3(0.72, 1.22, 1.52).multiplyScalar(
              r.radius + (r.index === layout.regions.length - 1 ? 24 : 0),
            )
          : outpost
            ? new Vector3(48, 41, 60)
            : new Vector3(42, 43, 58),
    [mode, extent, r, layout, outpost],
  );
  const framing = useMemo(
    () =>
      panelsHidden && !mobile
        ? new Vector3(0, mode === "explore" ? 3 : 0, 0)
        : mobile
          ? new Vector3(0, mode === "explore" ? 10 : r.radius * 0.2, 0)
          : new Vector3(-1, 0, 0.7).multiplyScalar(
              mode === "atlas" || mode === "territory" || mode === "faculty"
                ? extent *
                    (layout.territories.length
                      ? mode === "territory"
                        ? 0.2
                        : 0.18
                      : 0.1)
                : mode === "region"
                  ? r.radius * 0.24
                  : 10,
            ),
    [mobile, mode, r, extent, layout, panelsHidden],
  );
  const factor = mobile ? Math.max(1.05, 0.78 / (size.width / size.height)) : 1;
  useEffect(() => {
    moving.current = true;
    following.current = false;
    telemetry.current.cameraSettled = false;
    if (diagnostics.current)
      diagnostics.current.dataset.cameraSettled = "false";
  }, [center, reset, offset, framing, telemetry, diagnostics]);
  const counter = useRef(0);
  useEffect(() => {
    const element = gl.domElement,
      control = controls.current;
    element.tabIndex = 0;
    control?.listenToKeyEvents(element);
    const manual = (event: KeyboardEvent) => {
      if (
        !["ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(event.key)
      )
        return;
      moving.current = false;
      following.current = false;
      onManual();
    };
    element.addEventListener("keydown", manual, true);
    return () => {
      control?.stopListenToKeyEvents();
      element.removeEventListener("keydown", manual, true);
    };
  }, [gl, onManual]);
  useFrame((_, dt) => {
    if (!controls.current) return;
    const travel = tracking && telemetry.current.moving;
    const target = (
      travel ? new Vector3(...telemetry.current.position) : center.clone()
    ).add(framing);
    if (travel) {
      moving.current = true;
      following.current = true;
    }
    if (following.current && !travel) {
      moving.current = true;
      following.current = false;
    }
    if (moving.current) {
      const goal = target.clone().add(offset.clone().multiplyScalar(factor));
      camera.position.lerp(goal, reduced ? 1 : 1 - Math.exp(-dt * 4.5));
      controls.current.target.lerp(
        target,
        reduced ? 1 : 1 - Math.exp(-dt * 4.5),
      );
      controls.current.update();
      if (camera.position.distanceTo(goal) < 0.12 && !travel)
        moving.current = false;
    }
    telemetry.current.cameraSettled = !moving.current;
    if (diagnostics.current && ++counter.current % 6 === 0) {
      let total = 0,
        outpostCount = 0,
        lectureRegions = 0,
        territories = 0,
        faculties = 0,
        focused = false;
      scene.traverse((object) => {
        if (object.userData.researchOutpostId) outpostCount++;
        if (object.userData.lectureRegionId) lectureRegions++;
        if (object.userData.territoryId) territories++;
        if (object.userData.facultyId) faculties++;
        if (object.userData.checkpointId || object.userData.researchOutpostId) {
          if (object.userData.checkpointId) total++;
          if (
            object.userData.checkpointId === focusId ||
            object.userData.researchOutpostId === focusId
          ) {
            const p = new Vector3();
            object.getWorldPosition(p);
            p.y += 1;
            p.project(camera);
            focused =
              p.z > -1 &&
              p.z < 1 &&
              Math.abs(p.x) < 0.94 &&
              Math.abs(p.y) < 0.9;
          }
        }
      });
      Object.assign(diagnostics.current.dataset, {
        physicalCheckpoints: String(total),
        avatarId:
          scene.getObjectByName("study-traveler")?.children[0]?.children[0]
            ?.userData.avatarId ?? "",
        researchOutposts: String(outpostCount),
        lectureRegions: String(lectureRegions),
        territories: String(territories),
        faculties: String(faculties),
        focusedCheckpoint: focusId ?? "",
        focusedVisible: String(focused),
        cameraSettled: String(!moving.current),
        cameraMinDistance: String(controls.current.minDistance),
        cameraMaxDistance: String(controls.current.maxDistance),
        drawCalls: String(gl.info.render.calls),
        triangles: String(gl.info.render.triangles),
        traveling: String(telemetry.current.moving),
        travelKind: telemetry.current.motion ?? "idle",
        walkingSpeed: String(telemetry.current.speed ?? 0),
        jumping: String(telemetry.current.jumping ?? false),
        arrivedCheckpoint: telemetry.current.arrivedId,
        travelerPosition: telemetry.current.position
          .map((n) => n.toFixed(2))
          .join(","),
        cameraPosition: camera.position
          .toArray()
          .map((n) => n.toFixed(2))
          .join(","),
      });
    }
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!reduced}
      enableRotate
      enablePan
      enableZoom
      screenSpacePanning
      mouseButtons={{
        LEFT: MOUSE.ROTATE,
        MIDDLE: MOUSE.DOLLY,
        RIGHT: MOUSE.PAN,
      }}
      touches={{ ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }}
      dampingFactor={0.09}
      minDistance={12}
      maxDistance={Math.max(350, worldExtent * 3)}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.1}
      zoomSpeed={0.8}
      panSpeed={0.9}
      keys={{
        LEFT: "ArrowLeft",
        RIGHT: "ArrowRight",
        UP: "PageUp",
        BOTTOM: "PageDown",
      }}
      onStart={() => {
        moving.current = false;
        following.current = false;
        onManual();
      }}
    />
  );
}

export function Exploration({
  avatarId,
  panelsHidden,
  research,
  onOutpost,
  world,
  layout,
  progress,
  settings,
  region,
  mode,
  focusId,
  travelId,
  travelKind,
  travelCommand,
  onLevel,
  onLearned,
  onRegion,
  onTerritory,
  onExam,
  onEditor,
  tracking,
  onManual,
  reset,
  telemetry,
  diagnostics,
}: {
  research: ResearchState;
  avatarId: string;
  onOutpost: (id: string) => void;
  world: World;
  layout: WorldLayout;
  progress: Progress;
  settings: Settings;
  region: number;
  mode: ViewMode;
  focusId: string | null;
  travelId: string | null;
  travelKind: TravelKind;
  travelCommand: number;
  onLevel: (id: string) => void;
  onLearned: (id: string, learned: boolean) => void;
  onRegion: (index: number) => void;
  onTerritory: (index: number) => void;
  onExam: () => void;
  onEditor: () => void;
  tracking: boolean;
  onManual: () => void;
  reset: number;
  telemetry: RefObject<NavigationTelemetry>;
  diagnostics: RefObject<HTMLDivElement | null>;
  panelsHidden: boolean;
}) {
  const initial = useRef(
    focusId ??
      world.levels.find((l) => !isComplete(l, progress))?.id ??
      world.levels.at(-1)?.id ??
      "$exam",
  );
  const focus = layout.checkpoints.find((cp) => cp.id === focusId);
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const groupedPaths = useMemo(
    () =>
      layout.regions.map((r) =>
        layout.paths.filter(
          (p) =>
            p.regionIndex === r.index ||
            r.checkpoints.some((c) => c.id === p.from),
        ),
      ),
    [layout],
  );
  return (
    <>
      {layout.faculties.map((f) => (
        <group key={f.id}>
          <FacultyLandmass faculty={f} layout={layout} />
          {mode === "atlas" && (
            <SceneLabel center position={[f.center[0], 95, f.bounds.minZ - 30]}>
              <div className="terrain-territory-label faculty-label">
                <span>FACULTY CONTINENT</span>
                <strong>{f.title}</strong>
                <b>{regionProgress(f, world, progress).percent.toFixed(1)}%</b>
              </div>
            </SceneLabel>
          )}
        </group>
      ))}
      {layout.territories.map((t) => (
        <group
          key={t.id}
          name={`territory:${t.id}`}
          userData={{ territoryId: t.id }}
        >
          {(mode === "atlas" ||
            (mode === "faculty" &&
              layout.faculties
                .find((f) => f.regionIndices.includes(region))
                ?.regionIndices.includes(t.regionIndices[0]))) && (
            <SceneLabel
              center
              position={[t.center[0], t.center[1] + 35, t.center[2]]}
            >
              <button
                className="terrain-territory-label"
                onClick={() => onTerritory(t.index)}
                title={t.title}
              >
                <span>TERRITORY {String(t.index + 1).padStart(2, "0")}</span>
                <strong>{t.title}</strong>
                <small>
                  {t.regions.length} lectures · {t.levels.length} topics
                </small>
                <b>{regionProgress(t, world, progress).percent.toFixed(1)}%</b>
              </button>
            </SceneLabel>
          )}
        </group>
      ))}
      {layout.regions.map((r) => (
        <group key={r.id}>
          <RegionCompletion
            region={r}
            unlocked={regionProgress(r, world, progress).percent === 100}
            reduced={settings.reducedMotion}
          />
          <Terrain
            order={world.order}
            region={r}
            paths={groupedPaths[r.index]}
            low={settings.quality === "low"}
            reduced={settings.reducedMotion}
          />
          {((mode === "atlas" && !layout.territories.length) ||
            (mode === "territory" &&
              r.territoryIndex === layout.regions[region]?.territoryIndex)) && (
            <SceneLabel
              center
              position={[r.center[0], r.center[1] + 24, r.center[2]]}
            >
              <button
                className="terrain-region-label"
                onClick={() => onRegion(r.index)}
                title={r.title}
              >
                <span>LESSON {String(r.index + 1).padStart(2, "0")}</span>
                <strong>{r.title}</strong>
                <small>
                  {r.levels.length} topics ·{" "}
                  {regionProgress(r, world, progress).percent.toFixed(0)}%
                </small>
              </button>
            </SceneLabel>
          )}
        </group>
      ))}
      {layout.outposts?.map((site) => {
        const p = researchMetrics(research, world.id, site.lectureId);
        return (
          <ResearchBuilding
            order={world.order}
            key={site.id}
            site={site}
            percent={p.percent}
            done={p.done}
            total={p.total}
            focused={focusId === site.id}
            showLabel={
              site.regionIndex === region &&
              (mode === "region" || mode === "explore")
            }
            reduced={settings.reducedMotion}
            onOpen={onOutpost}
          />
        );
      })}
      {layout.paths.map((path) => (
        <Trail
          order={world.order}
          key={path.id}
          path={path}
          color={layout.regions[path.regionIndex].biome.accent}
          complete={
            !!world.levels.find(
              (l) => l.id === path.to && isComplete(l, progress),
            )
          }
        />
      ))}
      {layout.checkpoints.map((cp) => (
        <Checkpoint
          order={world.order}
          key={cp.id}
          cp={cp}
          complete={isComplete(cp.level, progress)}
          focused={focusId === cp.id}
          compact={mode === "region"}
          lowDetail={
            mode === "atlas" ||
            mode === "territory" ||
            mode === "faculty" ||
            cp.regionIndex !== region
          }
          showLabel={
            mode === "region"
              ? cp.regionIndex === region
              : mode === "explore" &&
                !!focus &&
                distance(cp.position, focus.position) < 28
          }
          accent={layout.regions[cp.regionIndex].biome.accent}
          reduced={settings.reducedMotion}
          onLevel={onLevel}
          onLearned={onLearned}
          active={activeTopic === cp.id}
          onHover={setActiveTopic}
          onLeave={(id) =>
            setActiveTopic((current) => (current === id ? null : current))
          }
        />
      ))}
      <Monument
        order={world.order}
        position={layout.gate}
        accent={layout.regions.at(-1)!.biome.accent}
        onClick={onExam}
      />
      {(region === layout.regions.length - 1 || !world.levels.length) &&
        (mode === "region" || mode === "explore") && (
          <SceneLabel
            position={[layout.gate[0], layout.gate[1] + 19, layout.gate[2]]}
            center
          >
            <button className="exam-monument-label" onClick={onExam}>
              <span>FINAL DESTINATION</span>
              <strong>Final Exam Gate</strong>
              <small>
                {metrics(world, progress).percent === 100
                  ? "Preparation complete"
                  : "Your final destination"}
              </small>
            </button>
          </SceneLabel>
        )}
      {!world.levels.length && (
        <SceneLabel
          position={[
            layout.regions[0].center[0],
            layout.regions[0].center[1] + 9,
            layout.regions[0].center[2],
          ]}
          center
        >
          <button className="pending-beacon" onClick={onEditor}>
            Syllabus pending — add lessons
          </button>
        </SceneLabel>
      )}
      <Traveler
        avatarId={avatarId}
        key={world.id}
        layout={layout}
        initialId={initial.current}
        targetId={travelId}
        travelKind={travelKind}
        travelCommand={travelCommand}
        progress={progress}
        world={world}
        telemetry={telemetry}
        reduced={settings.reducedMotion}
      />
      <Camera
        panelsHidden={panelsHidden}
        layout={layout}
        mode={mode}
        region={region}
        focusId={focusId}
        reset={reset}
        tracking={tracking}
        onManual={onManual}
        reduced={settings.reducedMotion}
        telemetry={telemetry}
        diagnostics={diagnostics}
      />
    </>
  );
}
