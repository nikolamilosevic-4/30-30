import { memo, useEffect, useMemo, useRef } from "react";
import { InstancedMesh, Object3D, Vector3 } from "three";
import type { Point3, RegionTerrain } from "./world-layout";

// Sculptural scenery only: none of these decorative structures is a study stop.
export const NeuralLandmark = memo(function NeuralLandmark({
  region,
  position,
}: {
  region: RegionTerrain;
  position: Point3;
}) {
  const motif = region.biome.neuralMotif ?? 0;
  const nodes = useRef<InstancedMesh>(null),
    branches = useRef<InstancedMesh>(null);
  const model = useMemo(() => {
    const points: Point3[] = [
      [0, 0, 0],
      [0, 12, 0],
    ];
    const edges: [number, number][] = [[0, 1]];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const p: Point3 =
        motif === 0
          ? [Math.cos(a) * 7, 18 + (i % 2) * 3, Math.sin(a) * 7]
          : motif === 1
            ? [(i - 2.5) * 3, 15 + Math.sin(i * 1.8) * 6, Math.cos(i * 1.8) * 3]
            : motif === 2
              ? [Math.cos(a) * 10, 12 + Math.sin(a) * 8, 0]
              : motif === 3
                ? [Math.cos(a) * 8, 14 + Math.sin(a) * 9, Math.sin(a) * 4]
                : [Math.cos(a) * 8, 14 + Math.sin(a * 2) * 7, Math.sin(a) * 8];
      points.push(p);
      edges.push([1, points.length - 1]);
      if (motif === 0) {
        points.push([p[0] * 1.45, p[1] + 5, p[2] * 1.45]);
        edges.push([points.length - 2, points.length - 1]);
      }
    }
    return { points, edges };
  }, [motif]);
  useEffect(() => {
    const dummy = new Object3D(),
      up = new Vector3(0, 1, 0);
    model.points.forEach((p, i) => {
      dummy.position.set(...p);
      dummy.quaternion.identity();
      dummy.scale.setScalar(i === 1 ? 3.2 : motif === 4 ? 1.7 : 0.9);
      dummy.updateMatrix();
      nodes.current!.setMatrixAt(i, dummy.matrix);
    });
    model.edges.forEach(([a, b], i) => {
      const start = new Vector3(...model.points[a]),
        end = new Vector3(...model.points[b]);
      dummy.position.copy(start).lerp(end, 0.5);
      dummy.quaternion.setFromUnitVectors(
        up,
        end.clone().sub(start).normalize(),
      );
      dummy.scale.set(0.35, start.distanceTo(end), 0.35);
      dummy.updateMatrix();
      branches.current!.setMatrixAt(i, dummy.matrix);
    });
    for (const mesh of [nodes.current!, branches.current!]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [model, motif]);
  return (
    <group position={position} name={`neural-landmark:${region.id}`}>
      <mesh position={[0, 0.4, 0]} receiveShadow>
        <cylinderGeometry args={[12, 13, 1, 12]} />
        <meshStandardMaterial color={region.biome.rock} />
      </mesh>
      <instancedMesh
        ref={nodes}
        args={[undefined, undefined, model.points.length]}
        castShadow
      >
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial
          color={region.biome.high}
          emissive={region.biome.accent}
          emissiveIntensity={0.45}
          roughness={0.3}
          metalness={0.2}
        />
      </instancedMesh>
      <instancedMesh
        ref={branches}
        args={[undefined, undefined, model.edges.length]}
        castShadow
      >
        <cylinderGeometry args={[0.7, 1, 1, 6]} />
        <meshStandardMaterial
          color={region.biome.accent}
          emissive={region.biome.accent}
          emissiveIntensity={0.35}
        />
      </instancedMesh>
      {motif > 0 &&
        [0, 1, 2].map((i) => (
          <mesh
            key={i}
            position={[0, motif === 1 ? 6 + i * 5 : 13, 0]}
            rotation={
              motif === 1 ? [Math.PI / 2, 0, i * 0.25] : [i * 0.6, i * 0.8, 0]
            }
            scale={
              motif === 1
                ? [1.3, 0.7, 1]
                : motif === 3
                  ? [0.8, 1.3, 1]
                  : [1, 1, 1]
            }
          >
            <torusGeometry args={[8 + i * 1.2, 0.45, 6, 40]} />
            <meshStandardMaterial
              color={region.biome.accent}
              emissive={region.biome.accent}
              emissiveIntensity={0.4}
              metalness={0.35}
              roughness={0.45}
            />
          </mesh>
        ))}
    </group>
  );
});
