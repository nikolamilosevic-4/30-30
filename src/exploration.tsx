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
  Raycaster,
  Vector3,
  MOUSE,
} from "three";
import { AvatarModel } from "./avatar-model";
import { flightDuration, flightPosition } from "./flight";
import { adjacentTopic, walkingRoute, type TravelKind } from "./walking";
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
import { firstVisibleSurface, gestures, noPick } from "./interaction";
import { topicCameraViews } from "./topic-camera";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import {
  academicTopicNumber,
  assignmentRouteStop,
  countsTowardCourseProgress,
  isComplete,
  metrics,
  type Progress,
  type Settings,
  type World,
} from "./domain";
import { regionProgress } from "./regions";
import {
  topicEntrance,
  worldArtOrder,
  type NavigationTelemetry,
  type Point3,
  type RegionTerrain,
  type ViewMode,
  type WorldCheckpoint,
  type WorldLayout,
} from "./world-layout";
import { Monument, Terrain, Trail } from "./terrain";
import { ArchitectureModel } from "./architecture";
import { ScriptHouse } from "./language-art";
import { StoneMaterial } from "./art-direction";
import { SceneLabel } from "./scene-label";
import { ResearchBuilding } from "./research-buildings";
import { FacultyLandmass } from "./cognitive-landmarks";
import { researchMetrics, type ResearchState } from "./research";
import { KingdomValleys } from "./kingdom-valleys";
import { TechnologyFacility, type Facility } from "./technology";
import { campusArtOrder, campusDistrict } from "./campus-design";
import { MedicalCampusBuilding } from "./medical-campus";

const NumberMarker = memo(function NumberMarker({
  value,
  color,
  order,
}: {
  value: number;
  color: string;
  order: number;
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
        <StoneMaterial color={order === 1 ? "#134535" : order === 2 ? "#ac5472" : "#b9ae8e"} />
      </mesh>
      <mesh position-z={order <= 5 ? .03 : 0}>
        <planeGeometry args={[1.4, 1.05]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} />
      </mesh>
    </group>
  );
});

const Checkpoint = memo(function Checkpoint({
  cp,
  number,
  order,
  district,
  complete,
  focused,
  lowDetail,
  accent,
  reduced,
  active,
}: {
  cp: WorldCheckpoint;
  number: number;
  order: number;
  district: number;
  complete: boolean;
  focused: boolean;
  lowDetail: boolean;
  accent: string;
  reduced: boolean;
  active: boolean;
}) {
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
    if (burst.current && material.current) {
      life.current = Math.max(0, life.current - dt);
      const t = 1 - life.current / 3;
      burst.current.visible = life.current > 0;
      burst.current.scale.setScalar(1 + t * 10);
      material.current.opacity = (1 - t) * 0.8;
    }
  });
  const color = complete ? "#a3efb1" : accent;
  const resource = cp.level.resource;
  const activity = assignmentRouteStop(cp.level)?.number;
  const court = order === campusArtOrder ? campusDistrict(district).facade :
    ["", "#206348", "#ffa698", "#d9b786", "#ac8563", "#e7c17d"][order] || "#b9ae8e";
  const cool = cp.regionIndex >= 5;
  const facility: Facility = resource?.kind === "repository" ? "compute"
    : resource?.kind === "videos" ? "theatre"
    : resource?.kind === "reading" ? (resource.purpose === "Supplementary material" ? "archive" : "library")
    : cool ? (cp.level.order % 2 ? "sensor" : "scope")
    : cp.level.order % 2 ? "coil" : "relay";
  return (
    <group
      ref={group}
      position={cp.position}
      rotation-y={cp.rotation ?? 0}
      name={`checkpoint:${cp.id}`}
      userData={{ checkpointId: cp.id, topicNumber: number }}
    >
      {order === campusArtOrder ? (
        <MedicalCampusBuilding program={activity ? "activity" : cp.level.campusProgram ?? "clinic"} activity={activity} district={district} simple={lowDetail} />
      ) : order === 9 ? <ScriptHouse index={cp.regionIndex} variant={cp.level.order} archive={resource?.kind === "completion"} /> : order === 7 ? <TechnologyFacility kind={facility} cool={cool} /> : <ArchitectureModel
        order={order}
        variant={cp.level.order}
        simple={lowDetail}
        lit
      />}
      <mesh position={[0, -0.5, 6.8]} receiveShadow name="topic-arrival-court">
        <cylinderGeometry args={[3, 3.3, 0.75, 40]} />
        {order === 7 ? <meshStandardMaterial color="#8b9caf" metalness={.5} roughness={.45} /> : <StoneMaterial color={court} />}
      </mesh>
      <mesh position={[0, -0.42, 4.7]} receiveShadow>
        <boxGeometry args={[3.4, 0.55, 2.8]} />
        {order === 7 ? <meshStandardMaterial color="#8b9caf" metalness={.5} roughness={.45} /> : <StoneMaterial color={court} />}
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
      {(focused || active) && (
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
      {(activity || countsTowardCourseProgress(cp.level)) && <NumberMarker value={number} color={color} order={order} />}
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
  onArrive,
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
  onArrive: (id: string, command: number) => void;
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
  const initial = useRef<Point3>(resolve(initialId) ?? layout.gate ?? layout.regions[0].center),
    body = useRef<Group>(null),
    model = useRef<Group>(null);
  const destination = useRef({ id: initialId, command: 0 }),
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
  const walk = useRef<
    | (SafeWalk & {
        traveled: number;
        speed: number;
        startId?: string;
        endId: string;
        reverse: boolean;
      })
    | null
  >(null);
  const lastCommand = useRef("");
  const surfaces = useRef<MotionSurface | null>(null);
  // Terrain instancing finishes in mount effects. Build the collision index
  // afterwards and reuse it across turns on this same layout.
  useEffect(() => {
    const surface = new MotionSurface(scene, layout);
    surfaces.current = surface;
    const arrival = surface.arrival(initialId, envelope);
    if (arrival) initial.current = arrival;
    body.current?.position.set(...initial.current);
    telemetry.current.position = [...initial.current];
    telemetry.current.arrivedId = initialId;
    telemetry.current.moving = false;
  }, [initialId, telemetry, scene, layout, envelope]);
  useEffect(() => {
    const key = `${travelCommand}:${travelKind}:${targetId}`;
    if (!targetId) return;
    if (key === lastCommand.current) return;
    if (targetId === "$exam" && metrics(world, progress).percent !== 100)
      return;
    lastCommand.current = key;
    if (flight.current && destination.current.id === targetId) {
      destination.current.command = travelCommand;
      return;
    }
    // Reverse the same sampled curve, even halfway through a jump or a
    // detour. The avatar keeps its exact height, progress and current speed.
    const active = walk.current;
    if (
      travelKind !== "fly" &&
      active &&
      (targetId === active.startId || targetId === active.endId)
    ) {
      active.reverse = targetId === active.startId;
      destination.current = { id: targetId, command: travelCommand };
      return;
    }
    const start = (from: Point3) => {
      const surface = surfaces.current!;
      surface.clearSamples();
      const to = surface.arrival(targetId, envelope);
      if (!to) {
        // A custom layout may have no safe landing. Retreat to the last
        // valid entrance rather than continuing an obsolete trip.
        const origin = telemetry.current.arrivedId;
        const home = surface.arrival(origin, envelope);
        if (!home) return;
        walk.current = null;
        setWalking(false);
        setJumping(false);
        destination.current = { id: origin, command: travelCommand };
        flight.current = {
          from,
          to: home,
          start: performance.now(),
          duration: flightDuration(from, home),
          clearance: surface.flightClearance(from, home, envelope),
        };
        setFlying(true);
        telemetry.current.moving = true;
        telemetry.current.motion = "fly";
        return;
      }
      const airborne = !!flight.current;
      const startId = telemetry.current.moving
        ? undefined
        : telemetry.current.arrivedId;
      flight.current = null;
      walk.current = null;
      setFlying(false);
      setWalking(false);
      setJumping(false);
      destination.current = { id: targetId, command: travelCommand };
      if (new Vector3(...from).distanceTo(new Vector3(...to)) < 0.05) {
        body.current?.position.set(...to);
        telemetry.current.position = [...to];
        telemetry.current.arrivedId = targetId;
        telemetry.current.moving = false;
        telemetry.current.motion = "idle";
        onArrive(targetId, travelCommand);
        return;
      }
      if (travelKind !== "fly" && !airborne) {
        const fieldOf = (id: string) =>
          layout.checkpoints.find((c) => c.id === id)?.regionIndex ??
          layout.outposts?.find((o) => o.id === id)?.regionIndex;
        const field = fieldOf(targetId);
        const sameField =
          field !== undefined && field === fieldOf(telemetry.current.arrivedId);
        // Prefer a real road. For side destinations without a direct edge,
        // let the collision planner find a safe crossing within this field.
        const sideways =
          travelKind === "side" &&
          sameField &&
          (!startId ||
            !layout.paths.some(
              (p) =>
                (p.to === targetId && p.from === startId) ||
                (p.from === targetId && p.to === startId),
            ));
        const path =
          (sideways ? planSafeWalk([from, to], to, surface, envelope) : null) ??
          planSafeWalk(
            walkingRoute(layout, from, targetId),
            to,
            surface,
            envelope,
          );
        if (path) {
          walk.current = {
            ...path,
            traveled: 0,
            speed: active?.speed ?? 0,
            startId,
            endId: targetId,
            reverse: false,
          };
          setWalking(true);
          telemetry.current.moving = true;
          telemetry.current.motion = "walk";
          return;
        }
        // Keep the existing fallback for imported landscapes with no safe walking route.
      }
      flight.current = {
        from,
        to: [...to],
        start: performance.now(),
        duration: flightDuration(from, to),
        clearance: Math.max(
          airborne ? 0 : 7,
          surface.flightClearance(from, to, envelope),
        ),
      };
      setFlying(true);
      telemetry.current.moving = true;
      telemetry.current.motion = "fly";
    };
    // An arrow pressed during levitation redirects immediately in the air.
    start([...telemetry.current.position]);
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
    onArrive,
  ]);
  useFrame(({ clock }, dt) => {
    if (!body.current) return;
    const f = flight.current;
    const w = walk.current;
    if (w) {
      const state = sampleSafeWalk(w, w.traveled);
      w.speed = walkingSpeed(w.speed, state.bridge, Math.min(dt, 0.1));
      const remaining = w.reverse ? w.traveled : w.total - w.traveled;
      const arrivalSpeed = Math.min(w.speed, Math.max(1.5, remaining * 5));
      const step = reduced
        ? remaining
        : Math.min(remaining, arrivalSpeed * Math.min(dt, 0.1));
      w.traveled = w.reverse
        ? Math.max(0, w.traveled - step)
        : Math.min(w.total, w.traveled + step);
      const sample = sampleSafeWalk(w, w.traveled),
        p = sample.position,
        ahead = sampleSafeWalk(
          w,
          w.reverse
            ? Math.max(0, w.traveled - 0.5)
            : Math.min(w.total, w.traveled + 0.5),
        ).position;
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
      if (w.traveled === (w.reverse ? 0 : w.total)) {
        walk.current = null;
        setWalking(false);
        setJumping(false);
        const { id, command } = destination.current;
        telemetry.current.arrivedId = id;
        onArrive(id, command);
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
        const { id, command } = destination.current;
        telemetry.current.arrivedId = id;
        onArrive(id, command);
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
  artOrder,
  panelsHidden,
  layout,
  mode,
  region,
  focusId,
  nextTopicId,
  reset,
  tracking,
  onManual,
  reduced,
  telemetry,
  diagnostics,
}: {
  artOrder: number;
  layout: WorldLayout;
  mode: ViewMode;
  region: number;
  focusId: string | null;
  nextTopicId: string | null;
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
  const aspect = size.width / Math.max(1, size.height);
  const composition = useMemo(() => {
    if (mode !== "explore" || !cp || cp.id === layout.examTopicId) return null;
    const next = layout.checkpoints.find(
      (candidate) => candidate.id === nextTopicId,
    );
    const composition = topicCameraViews(cp, next, aspect);
    const form = layout.regions[cp.regionIndex].biome.form;
    const factor = form === "maze" ? 1.38 : form === "ascent" ? .45 : form === "cortex" ? .39 :
      artOrder === 3 ? .65 : artOrder === 1 ? .74 : 1;
    if (factor !== 1) {
      // Keep the steep fallback for obstructed views. On slopes and in the
      // cortex, lower the first sight lines to include the skyline.
      for (const view of composition.views.slice(0,-1)) view.y *= factor;
      if (form === "ascent" || form === "cortex") {
        composition.look.y += .9;
        composition.views.unshift(new Vector3(.38, factor*.74, 1)
          .multiplyScalar(49 * Math.max(1,.82/aspect)));
      }
    }
    return composition;
  }, [aspect, mode, cp, layout, nextTopicId, artOrder]);
  const center = useMemo(() => {
    if (mode === "faculty" && faculty) return new Vector3(...faculty.center);
    if (mode === "territory" && territory)
      return new Vector3(...territory.center);
    if (mode === "atlas")
      return new Vector3(
        (layout.bounds.minX + layout.bounds.maxX) / 2,
        layout.regions[0].biome.form === "ascent" ? (layout.gate?.[1] ?? 40) * .49 : 20,
        (layout.bounds.minZ + layout.bounds.maxZ) / 2,
      );
    if (
      layout.gate && mode === "explore" &&
      (focusId === "$exam" || (cp && cp.id === layout.examTopicId))
    )
      return new Vector3(...layout.gate).add(new Vector3(0, 5, 0));
    if (mode === "explore" && outpost)
      return new Vector3(...outpost.center).add(new Vector3(0, 8, 0));
    if (composition) return composition.look;
    const regionCenter = new Vector3(...r.center);
    if (layout.gate && r.index === layout.regions.length - 1)
      regionCenter.lerp(new Vector3(...layout.gate), 0.12);
    return regionCenter;
  }, [mode, composition, r, layout, focusId, cp, territory, faculty, outpost]);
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
        ? r.biome.form === "ascent"
          ? new Vector3(extent * 0.62, extent * 0.72, extent * 1.48)
          : new Vector3(extent * 0.25, extent * 1.04, extent * 1.08)
        : mode === "region"
          ? (r.biome.form === "maze"
              ? new Vector3(0.26, 2.39, 1.44)
              : new Vector3(0.72, 1.22, 1.52)
            ).multiplyScalar(
              r.radius + (r.index === layout.regions.length - 1 ? 24 : 0),
            )
          : outpost
            ? new Vector3(
                63 * Math.sin(outpost.rotation + 0.23),
                27,
                63 * Math.cos(outpost.rotation + 0.23),
              )
            : new Vector3(42, 43, 58),
    [mode, extent, r, layout, outpost],
  );
  const phoneHub =
    mode === "explore" &&
    outpost &&
    mobile &&
    !panelsHidden &&
    size.height > 590;
  // Keep the sign and the traveler together in the visible area between the
  // expanded progression panel and the course selector on portrait phones.
  const factor = mobile
    ? Math.max(
        1.05,
        0.78 / aspect,
        phoneHub
          ? Math.min(2.8, (0.49 * size.height) / (size.height - 550))
          : 0,
      )
    : 1;
  const framing = useMemo(
    () =>
      mode === "explore" && outpost
        ? phoneHub
          ? new Vector3(0, (6900 * factor) / size.height, 0)
          : new Vector3(
              -Math.cos(outpost.rotation + 0.23),
              0,
              Math.sin(outpost.rotation + 0.23),
            ).multiplyScalar(panelsHidden ? 0 : 7)
        : composition
          ? new Vector3(0, mobile ? 3 : 0, 0)
          : panelsHidden && !mobile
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
    [
      composition,
      mobile,
      mode,
      r,
      extent,
      layout,
      panelsHidden,
      outpost,
      phoneHub,
      factor,
      size.height,
    ],
  );
  const composedOffset = useRef<Vector3 | null>(null);
  const sight = useRef(new Raycaster());
  useEffect(() => {
    moving.current = true;
    following.current = false;
    composedOffset.current = null;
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
        !["PageUp", "PageDown"].includes(event.key)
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
    const guard = gestures.get(gl.domElement);
    if (
      tracking &&
      guard?.dragged &&
      (guard.origins.size > 0 || performance.now() < guard.until)
    ) {
      moving.current = false;
      following.current = false;
      onManual();
      return;
    }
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
      if (composition && !composedOffset.current && !travel) {
        const head = composition.entrance.clone().add(new Vector3(0, 2.8, 0));
        const ray = sight.current;
        const view = composition.views.find((candidate) => {
          const eye = target.clone().add(candidate);
          const line = eye.clone().sub(head);
          ray.near = 1.8;
          ray.far = line.length() + 1;
          ray.set(head, line.normalize());
          return !firstVisibleSurface(ray, scene.children);
        });
        composedOffset.current = view ?? composition.views.at(-1)!;
      }
      const direction = composition
        ? (composedOffset.current ?? composition.views[0])
        : offset.clone().multiplyScalar(factor);
      const goal = target.clone().add(direction);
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
    const basis = camera.matrixWorld.elements;
    telemetry.current.cameraRight = [basis[0], 0, basis[2]];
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
        LEFT: MOUSE.PAN,
        MIDDLE: MOUSE.DOLLY,
        RIGHT: MOUSE.ROTATE,
      }}
      // InteractionControls combines twist, tilt and pinch in one camera update.
      touches={{}}
      dampingFactor={0.09}
      minDistance={12}
      maxDistance={Math.max(350, worldExtent * 3)}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.1}
      zoomSpeed={0.8}
      panSpeed={0.9}
      keys={{
        LEFT: "",
        RIGHT: "",
        UP: "PageUp",
        BOTTOM: "PageDown",
      }}
      onStart={() => {
        if (gestures.get(gl.domElement)?.origins.size) return;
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
  world,
  layout,
  progress,
  settings,
  region,
  mode,
  focusId,
  windowId,
  travelId,
  travelKind,
  travelCommand,
  onArrive,
  onRegion,
  onTerritory,
  onEditor,
  tracking,
  onManual,
  reset,
  telemetry,
  diagnostics,
}: {
  research: ResearchState;
  avatarId: string;
  world: World;
  layout: WorldLayout;
  progress: Progress;
  settings: Settings;
  region: number;
  mode: ViewMode;
  focusId: string | null;
  windowId: string | null;
  travelId: string | null;
  travelKind: TravelKind;
  travelCommand: number;
  onArrive: (id: string, command: number) => void;
  onRegion: (index: number) => void;
  onTerritory: (index: number) => void;
  onEditor: () => void;
  tracking: boolean;
  onManual: () => void;
  reset: number;
  telemetry: RefObject<NavigationTelemetry>;
  diagnostics: RefObject<HTMLDivElement | null>;
  panelsHidden: boolean;
}) {
  const artOrder = worldArtOrder(world);
  const initial = useRef(
    focusId ??
      world.levels.find((l) => !isComplete(l, progress))?.id ??
      world.levels.at(-1)?.id ??
      "$exam",
  );
  const groupedPaths = useMemo(
    () =>
      layout.regions.map((r) =>
        layout.paths.filter(
          (p) =>
            p.regionIndex === r.index ||
            r.checkpoints.some((c) => c.id === p.from) ||
            layout.outposts?.some(o=>o.regionIndex===r.index && o.id===p.from),
        ),
      ),
    [layout],
  );
  const kingdom = world.id === "bridging-fbn";
  return (
    <>
      {kingdom && <KingdomValleys layout={layout} />}
      {layout.faculties.map((f) => (
        <group key={f.id}>
          <FacultyLandmass faculty={f} layout={layout} />
          {!windowId && mode === "atlas" && (
            <SceneLabel center position={[f.center[0], f.center[1] + 366, f.bounds.minZ - 30]}>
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
          {!windowId &&
            (mode === "atlas" ||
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
                    {t.regions.length} lectures · {t.levels.filter(countsTowardCourseProgress).length} topics
                  </small>
                  <b>
                    {regionProgress(t, world, progress).percent.toFixed(1)}%
                  </b>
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
            order={artOrder}
            region={r}
            paths={groupedPaths[r.index]}
            low={settings.quality === "low"}
            reduced={settings.reducedMotion}
          />
          {!windowId &&
            ((mode === "atlas" && !layout.territories.length) ||
              (mode === "territory" &&
                r.territoryIndex ===
                  layout.regions[region]?.territoryIndex)) && (
              <SceneLabel
                center
                position={[r.center[0], r.center[1] + (kingdom ? 33 : 24), r.center[2]]}
              >
                <button
                  className="terrain-region-label"
                  onClick={() => onRegion(r.index)}
                  title={r.title}
                >
                  <span>LESSON {String(r.index + 1).padStart(2, "0")}</span>
                  <strong>{r.title}</strong>
                  <small>
                    {r.levels.filter(countsTowardCourseProgress).length} topics ·{" "}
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
            order={artOrder}
            key={site.id}
            district={layout.regions[site.regionIndex].territoryIndex}
            site={site}
            percent={p.percent}
            reduced={settings.reducedMotion}
          />
        );
      })}
      {layout.paths.map((path) => (
        <Trail
          order={artOrder}
          slope={artOrder === 4 && path.kind !== "bridge" ? layout.regions[path.regionIndex] : undefined}
          reduced={settings.reducedMotion}
          key={path.id}
          path={path}
          color={layout.regions[path.regionIndex].biome.accent}
          complete={
            !!layout.checkpoints.find(
              (c) => c.id === path.to && isComplete(c.level, progress),
            )
          }
        />
      ))}
      {layout.checkpoints
        .filter((cp) => cp.id !== layout.examTopicId)
        .map((cp) => (
          <Checkpoint
            order={artOrder}
            key={cp.id}
            cp={cp}
            district={layout.regions[cp.regionIndex].territoryIndex}
            number={assignmentRouteStop(cp.level)?.number ?? academicTopicNumber(world, cp.level)}
            complete={isComplete(cp.level, progress)}
            focused={focusId === cp.id}
            lowDetail={
              mode === "atlas" ||
              mode === "territory" ||
              mode === "faculty" ||
              cp.regionIndex !== region
            }
            accent={layout.regions[cp.regionIndex].biome.accent}
            reduced={settings.reducedMotion}
            active={windowId === cp.id}
          />
        ))}
      {layout.gate && (
        <Monument
          order={artOrder}
          position={layout.gate}
          topicId={layout.examTopicId}
          accent={layout.regions.at(-1)!.biome.accent}
        />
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
        onArrive={onArrive}
        progress={progress}
        world={world}
        telemetry={telemetry}
        reduced={settings.reducedMotion}
      />
      <Camera
        artOrder={artOrder}
        panelsHidden={panelsHidden}
        layout={layout}
        mode={mode}
        region={region}
        focusId={focusId}
        nextTopicId={adjacentTopic(
          layout.checkpoints.map((c) => c.id),
          focusId,
          1,
        )}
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
