import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Group, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SceneLabel } from "./scene-label";
import { StoneMaterial, artFor } from "./art-direction";
import { RockFoundation } from "./landscape";
import type { ResearchOutpostSite } from "./research-layout";
import type { Point3 } from "./world-layout";
type Box = { p: Point3; s: Point3 };
function Masonry({
  boxes,
  color,
  glow = false,
}: {
  boxes: Box[];
  color: string;
  glow?: boolean;
}) {
  const geometry = useMemo(() => {
    const parts = boxes.map((b) => new BoxGeometry(...b.s).translate(...b.p));
    const merged = mergeGeometries(parts) as BufferGeometry;
    parts.forEach((p) => p.dispose());
    return merged;
  }, [boxes]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow={!glow} receiveShadow>
      <StoneMaterial
        color={color}
        roughness={glow ? 0.25 : 0.72}
        metalness={glow ? 0.65 : 0.12}
        emissive={glow ? color : "#000000"}
        emissiveIntensity={glow ? 0.45 : 0}
      />
    </mesh>
  );
}
const kinds = [
  "OBSERVATORY",
  "RESEARCH LIBRARY",
  "FIELD LABORATORY",
  "REFERENCE ARCHIVE",
];
export const ResearchBuilding = memo(function ResearchBuilding({
  site,
  order,
  percent,
  done,
  total,
  showLabel,
  focused,
  reduced,
  onOpen,
}: {
  site: ResearchOutpostSite;
  order: number;
  percent: number;
  done: number;
  total: number;
  showLabel: boolean;
  focused: boolean;
  reduced: boolean;
  onOpen: (id: string) => void;
}) {
  const ring = useRef<Group>(null),
    pulse = useRef(0),
    last = useRef(percent);
  const neural = site.worldId === "neural-foundations",
    reasoning = site.worldId === "reasoning-decision-making";
  const stone = artFor(order).stone,
    metal = artFor(order).roof,
    light =
      percent === 100
        ? "#9df4c4"
        : site.cognitiveMotif !== undefined
          ? (site.accent ?? "#b5dfff")
          : neural
            ? "#b9bdff"
            : reasoning
              ? "#ffd89c"
              : "#a9ecde";
  const parts = useMemo(() => {
    const walls: Box[] = [],
      trim: Box[] = [],
      glass: Box[] = [];
    const add = (a: Box[], p: Point3, s: Point3) => a.push({ p, s });
    add(walls, [0, -1.2, 0], [28, 2.4, 28]);
    add(trim, [0, 0, 0], [27, 0.3, 27]);
    // Broad stair and open arrival court, facing the branching approach.
    for (let i = 0; i < 5; i++)
      add(walls, [0, i * 0.3 + 0.1, 8 - i * 0.7], [9, 0.3, 1]);
    for (const x of [-11, 11])
      for (const z of [-11, 11]) {
        add(trim, [x, -site.center[1] / 2 - 1, z], [1.6, site.center[1], 1.6]);
        add(walls, [x, 1, z], [2.5, 2, 2.5]);
      }
    if (site.architecture === 0) {
      add(walls, [-8, 4, -3], [6, 7, 10]);
      add(walls, [8, 4, -3], [6, 7, 10]);
      for (const x of [-8, 8]) {
        add(trim, [x, 7.8, -3], [7, 0.5, 11]);
        for (let z = -6; z <= 0; z += 3)
          add(glass, [x + (x < 0 ? -3.05 : 3.05), 4, z], [0.12, 2.2, 1.8]);
      }
    } else if (site.architecture === 1) {
      for (const x of [-7, 7]) {
        add(walls, [x, 6, -3], [5, 11, 15]);
        add(trim, [x, 12, -3], [6.5, 0.7, 16]);
        for (let y = 3; y < 11; y += 3)
          for (let z = -8; z < 4; z += 3)
            add(glass, [x + (x < 0 ? -2.55 : 2.55), y, z], [0.12, 1.7, 1.8]);
      }
      add(walls, [0, 10, -7], [10, 3.8, 5]);
      add(glass, [0, 10, -4.45], [8, 2, 0.15]);
      add(trim, [0, 12.3, -7], [11, 0.7, 6]);
    } else if (site.architecture === 2) {
      for (let i = 0; i < 3; i++) {
        const x = -7 + i * 7,
          y = 4 + i * 1.6;
        add(walls, [x, y / 2 + 1, -2 - i * 2], [6, y, 12]);
        add(trim, [x, y + 1.3, -2 - i * 2], [6.8, 0.55, 13]);
        add(glass, [x, y / 2 + 1, 4.05 - i * 2], [4.7, y * 0.65, 0.15]);
        for (let z = -7 - i * 2; z < 3 - i * 2; z += 2)
          add(trim, [x - 3.1, y / 2 + 1, z], [0.25, y + 1, 0.4]);
      }
      add(trim, [0, 9, -7], [15, 0.4, 5]);
    } else {
      add(walls, [0, 7, -4], [14, 12, 12]);
      add(trim, [0, 13.3, -4], [16, 0.9, 14]);
      add(walls, [0, 15, -5], [8, 3, 8]);
      add(trim, [0, 17, -5], [9, 0.7, 9]);
      for (let x = -5; x <= 5; x += 2.5) {
        add(trim, [x, 7, 2.2], [0.65, 12, 0.65]);
        add(glass, [x + 0.8, 7, 2.15], [1.1, 8, 0.15]);
      }
    }
    // Colonnaded entrance and illuminated lintel connect each silhouette to its court.
    for (const x of [-4, 4]) {
      add(walls, [x, 4, 5], [0.9, 6.6, 0.9]);
      add(trim, [x, 7.4, 5], [1.5, 0.5, 1.5]);
    }
    add(walls, [0, 7.8, 5], [10, 0.8, 2]);
    add(glass, [0, 7.8, 6.05], [8, 0.18, 0.15]);
    for (let x = -11; x <= 11; x += 2.2) {
      add(trim, [x, 0.5, -12], [0.15, 1, 0.15]);
    }
    add(trim, [0, 1.05, -12], [23, 0.15, 0.15]);
    return { walls, trim, glass };
  }, [site]);
  useFrame((_, dt) => {
    if (last.current !== percent) {
      last.current = percent;
      pulse.current = 2;
    }
    pulse.current = Math.max(0, pulse.current - dt);
    if (ring.current) {
      ring.current.rotation.y += reduced ? 0 : dt * 0.12;
      ring.current.scale.setScalar(
        1 +
          (!reduced ? Math.sin(pulse.current * 8) * pulse.current * 0.035 : 0),
      );
    }
  });
  return (
    <group
      position={site.center}
      rotation={[0, site.rotation, 0]}
      name={`research-outpost:${site.id}`}
      userData={{
        researchOutpostId: site.id,
        architecture: kinds[site.architecture],
      }}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(site.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <Masonry boxes={parts.walls} color={stone} />
      <Masonry boxes={parts.trim} color={metal} />
      <Masonry boxes={parts.glass} color={light} glow />
      {site.architecture === 0 && (
        <>
          <mesh position={[0, 4, -3]} castShadow>
            <cylinderGeometry args={[5.5, 6.2, 6, 32]} />
            <StoneMaterial color={stone} />
          </mesh>
          <mesh position={[0, 7, -3]} castShadow>
            <sphereGeometry
              args={[5.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]}
            />
            <meshStandardMaterial
              color={metal}
              metalness={0.25}
              roughness={0.62}
            />
          </mesh>
          <group position={[0, 8, -3]} rotation={[0.65, 0.3, 0]}>
            <mesh position={[0, 3.5, 0]} castShadow>
              <cylinderGeometry args={[0.95, 1.2, 8, 16]} />
              <meshStandardMaterial color={stone} metalness={0.6} />
            </mesh>
            <mesh position={[0, 7.6, 0]}>
              <cylinderGeometry args={[0.8, 0.8, 0.2, 16]} />
              <meshStandardMaterial
                color={light}
                emissive={light}
                emissiveIntensity={0.5}
              />
            </mesh>
          </group>
        </>
      )}
      {(site.architecture === 0
        ? [
            { x: -8, y: 9.5, z: -3, w: 7.3, d: 11.5 },
            { x: 8, y: 9.5, z: -3, w: 7.3, d: 11.5 },
          ]
        : site.architecture === 1
          ? [
              { x: -7, y: 13.8, z: -3, w: 6.8, d: 16.5 },
              { x: 7, y: 13.8, z: -3, w: 6.8, d: 16.5 },
            ]
          : site.architecture === 2
            ? [
                { x: -7, y: 6.9, z: -2, w: 7, d: 13.5 },
                { x: 0, y: 8.5, z: -4, w: 7, d: 13.5 },
                { x: 7, y: 10.1, z: -6, w: 7, d: 13.5 },
              ]
            : []
      ).map((roof, i) => (
        <mesh
          key={i}
          position={[roof.x, roof.y, roof.z]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[roof.w / 1.414, 1, roof.d / 1.414]}
          castShadow
        >
          <cylinderGeometry args={[0, 1, 3, 4]} />
          <meshStandardMaterial color={metal} roughness={0.7} metalness={0.3} />
        </mesh>
      ))}
      {site.architecture === 3 && (
        <mesh position={[0, 19, -5]} castShadow>
          <cylinderGeometry args={[0.1, 4, 5, 8]} />
          <meshStandardMaterial
            color={metal}
            roughness={0.65}
            metalness={0.3}
          />
        </mesh>
      )}
      <RockFoundation height={site.center[1]} radius={19.8} order={order} />
      <group ref={ring} position={[0, 0.25, 11]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.8, 2.05, 48]} />
          <meshStandardMaterial color={metal} />
        </mesh>
        {percent > 0 && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry
              args={[1.8, 2.1, 48, 1, 0, (Math.PI * 2 * percent) / 100]}
            />
            <meshBasicMaterial color={light} />
          </mesh>
        )}
      </group>
      {(showLabel || focused) && (
        <SceneLabel center position={[0, site.architecture === 3 ? 24 : 18, 0]}>
          <button
            className={`research-outpost-label ${focused ? "focused" : ""}`}
            data-outpost-id={site.id}
            title={site.title}
            onClick={() => onOpen(site.id)}
          >
            <span>RESEARCH OUTPOST · {kinds[site.architecture]}</span>
            <strong>{site.title}</strong>
            <small>
              {done}/{total} reviewed · {percent.toFixed(0)}% · Always
              accessible
            </small>
          </button>
        </SceneLabel>
      )}
    </group>
  );
});
