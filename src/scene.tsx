import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Object3D, PCFShadowMap, ACESFilmicToneMapping, Vector3 } from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { metrics, type Progress, type Settings, type World } from "./domain";
import { Exploration } from "./exploration";
import { artFor } from "./art-direction";
import { Sea } from "./landscape";
import { HubIsland, OverworldCauseways, HUB_POSITIONS } from "./overworld";
import { SceneLabel, SceneLabelRoot } from "./scene-label";
import { preciseEvents } from "./interaction";
import { InteractionControls } from "./interaction-controls";
import type {
  NavigationTelemetry,
  Point3,
  ViewMode,
  WorldLayout,
} from "./world-layout";

const colors = ["#8ce9d0", "#c1aff3", "#cfe1a2", "#a6ceef", "#f0ca9a"];
const hubPositions = HUB_POSITIONS;
function WorldHub({
  worlds,
  progress,
  onWorld,
}: {
  worlds: World[];
  progress: Progress;
  onWorld: (id: string) => void;
}) {
  const { camera, size } = useThree(),
    controls = useRef<OrbitImpl>(null),
    moving = useRef(true);
  const mobile = size.width <= 700;
  const hubScale = mobile ? Math.max(1, (size.height / size.width) * 0.88) : 1;
  const hubTarget = new Vector3(-8, 4, 1);
  const hubCamera = new Vector3(88, 82, 116)
    .multiplyScalar(hubScale)
    .add(hubTarget);
  useEffect(() => {
    moving.current = true;
  }, [size.width, size.height]);
  useFrame((_, dt) => {
    if (!moving.current || !controls.current) return;
    camera.position.lerp(hubCamera, 1 - Math.exp(-dt * 3.5));
    controls.current.target.lerp(hubTarget, 1 - Math.exp(-dt * 3.5));
    controls.current.update();
    if (camera.position.distanceTo(hubCamera) < 0.1) moving.current = false;
  });
  return (
    <>
      <OverworldCauseways orders={worlds.map((w) => w.order)} />
      {worlds.map((w) => {
        const position = hubPositions[w.order - 1],
          p = metrics(w, progress),
          color = colors[w.order - 1];
        return (
          <group
            key={w.id}
            position={position}
            onClick={(e) => {
              e.stopPropagation();
              onWorld(w.id);
            }}
          >
            <HubIsland order={w.order} />
            <SceneLabel position={[0, mobile ? 0 : 1, 17]} center>
              <button
                className="subject-portal"
                onClick={() => onWorld(w.id)}
                aria-label={`Explore ${w.title}`}
                title={w.title}
                style={{ "--portal-color": color } as React.CSSProperties}
              >
                <span className="portal-number" aria-hidden="true">
                  0{w.order}
                </span>
                <span className="portal-copy">
                  <strong>{w.title}</strong>
                  <small>
                    {p.percent === null
                      ? "Syllabus pending"
                      : `${p.percent.toFixed(0)}% complete · ${w.levels.length} topics`}
                  </small>
                </span>
              </button>
            </SceneLabel>
          </group>
        );
      })}
      <OrbitControls
        ref={controls}
        onStart={() => {
          moving.current = false;
        }}
        makeDefault
        target={hubTarget}
        minDistance={30}
        maxDistance={Math.max(180, 180 * hubScale)}
        maxPolarAngle={Math.PI / 2.1}
        enableDamping
      />
    </>
  );
}
export default function GameScene({
  avatarId,
  panelsHidden,
  research,
  onOutpost,
  worlds,
  worldId,
  progress,
  settings,
  layout,
  region,
  mode,
  focusId,
  travelId,
  travelKind,
  travelCommand,
  onWorld,
  onLevel,
  onLearned,
  onRegion,
  onTerritory,
  onExam,
  onEditor,
  onFailure,
  reset,
  tracking,
  onManual,
  telemetry,
}: {
  panelsHidden: boolean;
  avatarId: string;
  research: import("./research").ResearchState;
  onOutpost: (id: string) => void;
  worlds: World[];
  worldId: string | null;
  progress: Progress;
  settings: Settings;
  layout: WorldLayout | null;
  region: number;
  mode: ViewMode;
  focusId: string | null;
  travelId: string | null;
  travelKind: import("./walking").TravelKind;
  travelCommand: number;
  onWorld: (id: string) => void;
  onLevel: (id: string) => void;
  onLearned: (id: string, learned: boolean) => void;
  onRegion: (index: number) => void;
  onTerritory: (index: number) => void;
  onExam: () => void;
  onEditor: () => void;
  onFailure: () => void;
  reset: number;
  tracking: boolean;
  onManual: () => void;
  telemetry: RefObject<NavigationTelemetry>;
}) {
  const world = worlds.find((w) => w.id === worldId),
    low = settings.quality === "low",
    labels = useRef<HTMLDivElement>(null),
    diagnostics = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement | null>(null),
    failure = useRef(onFailure);
  failure.current = onFailure;
  const lost = useMemo(() => () => failure.current(), []);
  useEffect(
    () => () => {
      canvas.current?.removeEventListener("webglcontextlost", lost);
    },
    [lost],
  );
  const art = artFor(world?.order ?? 1);
  const sunTarget = useMemo(() => new Object3D(), []);
  const focus = layout?.outposts?.find((o) => o.id === focusId)?.center ??
    layout?.checkpoints.find((cp) => cp.id === focusId)?.position ??
    layout?.regions[Math.max(0, region)]?.center ?? [0, 0, 0];
  useEffect(() => {
    sunTarget.position.set(...(focus as Point3));
  }, [sunTarget, focus]);
  return (
    <div
      className="three-world"
      ref={diagnostics}
      data-testid="physical-world"
      data-view-mode={mode}
    >
      <div className="scene-labels" ref={labels} />
      <SceneLabelRoot.Provider value={labels}>
        <Canvas
          events={preciseEvents}
          aria-label={
            world
              ? `${world.title} interactive 3D topic environment`
              : `${worlds.length} university courses in 3D`
          }
          shadows={low ? false : { type: PCFShadowMap }}
          dpr={low ? 1 : [1, 1.5]}
          camera={{ position: [58, 66, 85], fov: 42, near: 0.2, far: 20000 }}
          gl={{
            antialias: !low,
            toneMapping: ACESFilmicToneMapping,
            toneMappingExposure: 1.25,
            powerPreference: low ? "low-power" : "high-performance",
          }}
          onCreated={({ gl }) => {
            canvas.current = gl.domElement;
            gl.domElement.addEventListener("webglcontextlost", lost);
          }}
        >
          <color attach="background" args={[art.sky]} />
          <fog
            attach="fog"
            args={[
              art.sky,
              mode === "atlas" || mode === "faculty"
                ? 6000
                : mode === "territory"
                  ? 1400
                  : 180,
              mode === "atlas" || mode === "faculty"
                ? 18000
                : mode === "territory"
                  ? 4500
                  : 700,
            ]}
          />
          <ambientLight intensity={0.6} />
          <hemisphereLight args={["#d5e5ee", "#4e493c", 1.2]} />
          <primitive object={sunTarget} />
          <directionalLight
            target={sunTarget}
            position={[focus[0] - 80, focus[1] + 160, focus[2] + 100]}
            intensity={3.4}
            color={art.sun}
            castShadow={!low}
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-110}
            shadow-camera-right={110}
            shadow-camera-top={110}
            shadow-camera-bottom={-110}
            shadow-camera-far={450}
            shadow-bias={-0.00025}
            shadow-normalBias={0.08}
            shadow-radius={3}
          />
          <directionalLight
            position={[100, 80, -80]}
            intensity={0.65}
            color="#bad9f5"
          />
          <Sea order={world?.order ?? 1} reduced={settings.reducedMotion} />
          {world && layout ? (
            <Exploration
              avatarId={avatarId}
              panelsHidden={panelsHidden}
              research={research}
              onOutpost={onOutpost}
              key={world.id}
              world={world}
              layout={layout}
              progress={progress}
              settings={settings}
              region={region}
              mode={mode}
              focusId={focusId}
              travelId={travelId}
              travelKind={travelKind}
              travelCommand={travelCommand}
              onLevel={onLevel}
              onLearned={onLearned}
              onRegion={onRegion}
              onTerritory={onTerritory}
              onExam={onExam}
              onEditor={onEditor}
              reset={reset}
              tracking={tracking}
              onManual={onManual}
              telemetry={telemetry}
              diagnostics={diagnostics}
            />
          ) : (
            <WorldHub
              key="hub"
              worlds={worlds}
              progress={progress}
              onWorld={onWorld}
            />
          )}
          <InteractionControls
            resetKey={`${worldId}:${mode}:${focusId}:${reset}:${panelsHidden}`}
            reduced={settings.reducedMotion}
            overviewExtent={
              layout
                ? Math.max(
                    layout.bounds.maxX - layout.bounds.minX,
                    layout.bounds.maxZ - layout.bounds.minZ,
                  )
                : 150
            }
          />
        </Canvas>
      </SceneLabelRoot.Provider>
    </div>
  );
}
