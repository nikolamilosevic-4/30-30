import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { readingHouse } from "./mandatory-readings";
import { Canvas } from "@react-three/fiber";
import { Object3D, PCFShadowMap, ACESFilmicToneMapping } from "three";
import {
  academicTopicNumber,
  metrics,
  type Progress,
  type Settings,
  type World,
} from "./domain";
import { Exploration } from "./exploration";
import { artFor } from "./art-direction";
import { Sea } from "./landscape";
import { NeuralSky } from "./neural-grove";
import { CodeSky } from "./simulation";
import { WorldAtmosphere } from "./world-atmosphere";
import { WorldHub } from "./course-menu";
import { campusArtOrder } from "./campus-design";
import { SceneLabelRoot } from "./scene-label";
import { preciseEvents, type DestinationHover } from "./interaction";
import { InteractionControls } from "./interaction-controls";
import { DestinationAnchor, DestinationWindow } from "./destination-window";
import { QuizButton } from "./lesson-library";
import { researchMetrics } from "./research";
import { worldArtOrder } from "./world-layout";
import type {
  NavigationTelemetry,
  Point3,
  ViewMode,
  WorldLayout,
} from "./world-layout";

export default function GameScene({
  avatarId,
  panelsHidden,
  research,
  onOutpost,
  worlds,
  worldId,
  lastWorldId,
  progress,
  settings,
  layout,
  region,
  mode,
  focusId,
  windowId: pinnedWindowId,
  onDestinationPress,
  onTravel,
  travelId,
  travelKind,
  travelCommand,
  onArrive,
  onWorld,
  onOpenTopic,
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
  lastWorldId: string | null;
  progress: Progress;
  settings: Settings;
  layout: WorldLayout | null;
  region: number;
  mode: ViewMode;
  focusId: string | null;
  windowId: string | null;
  onDestinationPress: (id: string | null) => void;
  onTravel: (id: string) => void;
  travelId: string | null;
  travelKind: import("./walking").TravelKind;
  travelCommand: number;
  onArrive: (id: string, command: number) => void;
  onWorld: (id: string) => void;
  onOpenTopic: (id: string) => void;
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
    destinationCard = useRef<HTMLElement>(null),
    clearPreview = useRef<(() => void) | null>(null),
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
  const artOrder = world ? worldArtOrder(world) : 0;
  const art = artFor(artOrder);
  const matrix = artOrder === 1, cortex = artOrder === 2, alpine = artOrder === 4;
  const [labelsReady, setLabelsReady] = useState(false);
  const attachLabels = useCallback((element: HTMLDivElement | null) => {
    labels.current = element;
    setLabelsReady(!!element);
  }, []);
  const [hover, setHover] = useState<DestinationHover | null>(null);
  const hoveredTopic = hover &&
    layout?.checkpoints.find((cp) => cp.id === hover.id);
  const hoveredHub = hover && layout?.outposts?.find((o) => o.id === hover.id);
  const windowId = hoveredTopic?.id ?? hoveredHub?.id ?? pinnedWindowId;
  const kingdom = world?.id === "bridging-fbn";
  const technology = world?.order === 7;
  const language = world?.order === 9;
  const campus = artOrder === campusArtOrder;
  const sunTarget = useMemo(() => new Object3D(), []);
  const focus = layout?.outposts?.find((o) => o.id === focusId)?.center ??
    layout?.checkpoints.find((cp) => cp.id === focusId)?.position ??
    layout?.regions[Math.max(0, region)]?.center ?? [0, 0, 0];
  useEffect(() => {
    sunTarget.position.set(...(focus as Point3));
  }, [sunTarget, focus]);
  const topic = layout?.checkpoints.find((cp) => cp.id === windowId);
  const reading = topic && readingHouse(topic.id);
  const assignment = topic?.level.resource?.kind === "completion";
  const examTopic = !!topic && topic.id === layout?.examTopicId;
  const outpost = layout?.outposts?.find((site) => site.id === windowId);
  const papers =
    outpost && researchMetrics(research, outpost.worldId, outpost.lectureId);
  const exam = windowId === "$exam" && layout?.gate && world;
  const canTravelToExam = exam && metrics(exam, progress).percent === 100;
  const building =
    topic?.position ?? outpost?.center ?? (exam && layout ? layout.gate : null);
  const anchor: Point3 | null = building
    ? [building[0], building[1] + (topic && !examTopic ? 11 : 22), building[2]]
    : null;
  const learned =
    !!topic && topic.level.tasks.every((task) => progress.tasks[task.id]);
  return (
    <div
      className="three-world"
      ref={diagnostics}
      id={world ? undefined : "study-navigation"}
      tabIndex={world ? undefined : -1}
      role={world ? undefined : "navigation"}
      aria-label={world ? undefined : "Study worlds"}
      data-testid="physical-world"
      data-view-mode={mode}
      data-animal-kingdom={kingdom || undefined}
      data-technology-world={technology || undefined}
    >
      <div className="scene-labels" ref={attachLabels} />
      {windowId && anchor && (
        <DestinationWindow
          key={windowId}
          card={destinationCard}
          id={windowId}
          title={topic?.level.title ?? outpost?.title ?? "Final Exam Gate"}
          caption={
            topic
              ? reading ? "Required reading" : assignment ? "Assignment" : `Topic ${String(world ? academicTopicNumber(world, topic.level) : topic.level.order).padStart(2, "0")}`
              : outpost
                ? "Research and Quiz Hub"
                : "Final destination"
          }
          detail={
            papers
              ? `${papers.done}/${papers.total} reviewed · ${papers.percent.toFixed(0)}%`
              : exam
                ? canTravelToExam
                  ? "Preparation complete"
                  : "Complete every topic to travel here."
                : undefined
          }
          onClose={() => {
            clearPreview.current?.();
            onDestinationPress(null);
          }}
          onTravel={topic || outpost ? () => onDestinationPress(windowId) : undefined}
          reduced={settings.reducedMotion}
        >
          {topic ? (
            <>
              <button type="button" onClick={() => onOpenTopic(topic.id)}>
                {reading ? "Open Reading" : assignment ? "Open Assignment" : "Open Topic"}
              </button>
              {examTopic && (
                <button type="button" onClick={onExam}>
                  Exam Details
                </button>
              )}
              {!assignment && !reading && (
                <button type="button" onClick={() => onLearned(topic.id, !learned)}>
                  {learned ? "Mark as Unlearned" : "Mark as Learned"}
                </button>
              )}
              {!reading && topic.level.lectureBlockId && world?.lectureBlocks?.find(b=>b.id===topic.level.lectureBlockId)?.levelIds.filter(id=>!world.levels.find(l=>l.id===id)?.resource).at(-1)===topic.id && <QuizButton id={topic.level.lectureBlockId}/>}
            </>
          ) : outpost ? (
            <>
            <button type="button" onClick={() => onOutpost(outpost.id)}>
              Open Research Papers
            </button>
            <QuizButton id={outpost.lectureId}/>
            </>
          ) : (
            <>
              <button type="button" onClick={onExam}>
                Exam Details
              </button>
              <button
                type="button"
                disabled={!canTravelToExam}
                onClick={() => onTravel("$exam")}
              >
                Travel to Gate
              </button>
            </>
          )}
        </DestinationWindow>
      )}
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
                ? (kingdom ? 460 : 6000)
                : mode === "territory"
                  ? 1400
                  : (kingdom ? 88 : mode === "explore" && (matrix || cortex) ? 58 : alpine ? 110 : 180),
              mode === "atlas" || mode === "faculty"
                ? (kingdom ? 1450 : 18000)
                : mode === "territory"
                  ? 4500
                  : (kingdom ? 475 : mode === "explore" && (matrix || cortex) ? 285 : alpine ? 540 : 700),
            ]}
          />
          <ambientLight intensity={kingdom ? 0.41 : matrix ? .35 : 0.6} />
          <hemisphereLight args={matrix ? ["#8bffca","#042623",.85] : cortex ? ["#ffe4d5","#9f2153",1.24] : alpine ? ["#d5ecff","#687991",1.12] : kingdom ? ["#d9f0ff", "#63624a", 1.6] : technology ? ["#cedeff", "#53637f", 1.55] : language ? ["#e2f5ee", "#80627c", 1.52] : campus ? ["#e3f3ff", "#7d9184", 1.45] : ["#d5e5ee", "#4e493c", 1.2]} />
          <primitive object={sunTarget} />
          <directionalLight
            target={sunTarget}
            position={[focus[0] - 80, focus[1] + 160, focus[2] + 100]}
            intensity={matrix ? 2 : kingdom || language ? 3.25 : 3.4}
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
            color={matrix ? "#22fc86" : cortex ? "#f893cd" : "#bad9f5"}
          />
          {artOrder >= 1 && artOrder <= 5 && <WorldAtmosphere order={artOrder} />}
          {matrix && <CodeSky reduced={settings.reducedMotion} />}
          {cortex && <NeuralSky low={low} reduced={settings.reducedMotion} />}
          {!matrix && !cortex && !alpine && <Sea order={artOrder} reduced={settings.reducedMotion} />}
          {world && layout ? (
            <Exploration
              avatarId={avatarId}
              panelsHidden={panelsHidden}
              research={research}
              key={world.id}
              world={world}
              layout={layout}
              progress={progress}
              settings={settings}
              region={region}
              mode={mode}
              focusId={focusId}
              windowId={windowId}
              travelId={travelId}
              travelKind={travelKind}
              travelCommand={travelCommand}
              onArrive={onArrive}
              onRegion={onRegion}
              onTerritory={onTerritory}
              onEditor={onEditor}
              reset={reset}
              tracking={tracking}
              onManual={onManual}
              telemetry={telemetry}
              diagnostics={diagnostics}
            />
          ) : labelsReady ? (
            <WorldHub
              key="hub"
              worlds={worlds}
              progress={progress}
              activeId={lastWorldId}
              labels={labels}
              reset={reset}
              onWorld={onWorld}
            />
          ) : null}
          {anchor && building && (
            <DestinationAnchor
              key={windowId}
              card={destinationCard}
              point={anchor}
              base={building}
              avoidPoint={hoveredTopic || hoveredHub ? hover ?? undefined : undefined}
            />
          )}
          <InteractionControls
            exploreRegion={mode === "explore" ? Math.max(0,region) : undefined}
            layout={layout}
            telemetry={telemetry}
            onDestinationPress={
              world && layout ? onDestinationPress : undefined
            }
            onDestinationHover={world && layout ? setHover : undefined}
            clearPreview={clearPreview}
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
