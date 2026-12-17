import { memo, useEffect, useMemo } from "react";
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { ArchitectureModel } from "./architecture";
import { artFor, StoneMaterial } from "./art-direction";
import { Forest } from "./landscape";
import { Trail } from "./terrain";
import { SimulationSurface } from "./simulation";
import { Scenery } from "./scenery-geometry";
import { neuron } from "./neural-grove";
import { TechnologyFacility } from "./technology";
import { InscriptionStele, ScriptHouse } from "./language-art";
import { campusArtOrder } from "./campus-design";
import { MedicalCampusBuilding } from "./medical-campus";
import type { Point3, WorldPath } from "./world-layout";

// Composed miniature environments, independent of the curriculum generator.
const plans = [
  {
    radius: 15,
    ridge: 15,
    rotation: -0.22,
    trees: [
      [-10, -3],
      [-9, 0],
      [-9, 4],
      [8, -5],
      [10, -2],
      [9, 1],
      [-7, -8],
      [5, -9],
    ],
  },
  {
    radius: 14,
    ridge: 24,
    rotation: 0.25,
    trees: [
      [-10, -2],
      [-9, 3],
      [-8, 6],
      [8, -3],
      [9, 0],
      [8, 4],
      [6, 8],
      [-7, -7],
      [5, -8],
      [0, -10],
    ],
  },
  {
    radius: 15,
    ridge: 18,
    rotation: 0.16,
    trees: [
      [-9, -4],
      [-10, 0],
      [-9, 4],
      [9, -5],
      [10, -1],
      [9, 3],
      [6, 8],
      [-6, -8],
      [2, -10],
      [-3, -9],
      [6, -7],
      [-6, 8],
    ],
  },
  {
    radius: 14,
    ridge: 28,
    rotation: -0.25,
    trees: [
      [-9, -1],
      [-9, 3],
      [-8, 6],
      [8, -3],
      [9, 1],
      [7, 5],
      [-5, -8],
      [5, -7],
    ],
  },
  {
    radius: 16,
    ridge: 20,
    rotation: 0.05,
    trees: [
      [-11, 0],
      [-10, 3],
      [11, -2],
      [10, 3],
      [8, 7],
    ],
  },
  {
    radius: 14,
    ridge: 16,
    rotation: 0.15,
    trees: [
      [-9, -3], [-9, 2], [-7, 6], [8, -4], [9, 0],
      [7, 4], [-6, -7], [-2, -9], [4, -8],
    ],
  },
  { radius: 14, ridge: 8, rotation: 0, trees: [] },
  { radius: 15, ridge: 14, rotation: -.18, trees: [[-9, -4], [-8, 6], [8, -5], [9, 3], [3, -9]] },
  { radius: 15, ridge: 7, rotation: 0, trees: [[-10,-4],[-8,4],[8,-6],[10,4],[2,-10]] },
];
const hubPlan = (order: number) => plans[order === campusArtOrder ? 8 : order === 9 ? 7 : order - 1] ?? plans[0];
function surface(order: number, x: number, z: number) {
  const hill = (cx: number, cz: number, h: number, wx: number, wz: number) =>
    Math.exp(-((x - cx) ** 2 / wx + (z - cz) ** 2 / wz)) * h;
  let height = 0;
  if (order === 1) height = hill(-6, -7, 4.5, 50, 45) + hill(8, -7, 3, 28, 30);
  if (order === 2) height = hill(-5, -9, 16, 30, 30) + hill(4, -9, 11, 24, 24);
  if (order === 3) height = hill(-6, -8, 8, 50, 40) + hill(7, -7, 6, 40, 44);
  if (order === 4)
    height =
      hill(-5, -9, 21, 24, 28) +
      hill(2, -11, 25, 20, 15) +
      hill(8, -8, 15, 20, 25);
  if (order === 5) {
    const r = Math.sqrt((x + 1) ** 2 / 130 + (z + 9) ** 2 / 35);
    const t = Math.max(0, Math.min(1, (1.2 - r) / 0.55));
    height = 11 * t * t * (3 - 2 * t) + hill(10, -6, 5, 20, 25);
  }
  if (order === 6)
    height = hill(-6, -6, 8, 24, 42) + hill(6, -8, 5, 32, 28);
  if (order === 7) return 4.2 + Math.max(0, 2.8 - Math.hypot(x, z + 6) * .32);
  if (order === 9) height = hill(-3, -6, 6.7, 42, 30) + hill(6, -2, 3.2, 30, 35);
  if (order === campusArtOrder) height = hill(0, -3, 1.55, 170, 140);
  const erosion =
    (Math.sin(x * 1.3 + z * 0.55) + Math.cos(z * 1.2 - x * 0.3)) *
    0.22 *
    Math.min(3, height / 4);
  return 4.2 + height + erosion + Math.sin(x * 0.42) * Math.sin(z * 0.33) * 0.3;
}
function islandGeometry(order: number) {
  const p: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    segments = 112,
    rings = 34,
    plan = hubPlan(order),
    art = artFor(order);
  for (let r = 0; r <= rings + 12; r++)
    for (let a = 0; a <= segments; a++) {
      const theta = (a / segments) * Math.PI * 2,
        cliff = Math.max(0, r - rings) / 12;
      const radius =
        plan.radius *
        (order === 5 ? .85 / Math.max(Math.abs(Math.cos(theta)), Math.abs(Math.sin(theta))) :
          1 + Math.sin(theta * 3 + order) * 0.1 + Math.cos(theta * 7) * 0.045) *
        (r <= rings
          ? r / rings
          : 1 + Math.sin(cliff * Math.PI) * 0.045 - cliff * 0.04);
      const bay =
        order === 3 ? 1 - 0.18 * Math.max(0, Math.cos(theta - 0.4)) ** 6 : 1;
      const x =
          Math.cos(theta) *
          radius *
          (order === 1 ? 1.15 : order === 4 ? 0.92 : 1) *
          bay,
        z =
          Math.sin(theta) *
          radius *
          (order === 1 ? 0.86 : order === 4 ? 1.1 : 1) *
          bay,
        top = surface(order, x, z);
      const y =
        top * (1 - cliff) -
        5 * cliff +
        Math.sin(theta * 19 + cliff * 24) * cliff * (1 - cliff);
      const color = new Color(cliff ? art.rock : art.ground).lerp(
        new Color(cliff ? art.stone : art.meadow),
        (Math.sin(x * 0.7 + z * 0.5) + 1) * 0.12,
      );
      if (!cliff && order === 4)
        color.lerp(new Color("#eef1e8"), Math.min(1, Math.max(0, (y - 7) / 7)));
      if (!cliff && y > 12 && order !== 4)
        color.lerp(new Color(art.rock), Math.min(0.8, (y - 12) / 12));
      p.push(x, y, z);
      colors.push(...color.toArray());
      uv.push(x / 8, z / 8 + y / 12);
      if (r && a) {
        const i = r * (segments + 1) + a;
        idx.push(
          i,
          i - 1,
          i - segments - 2,
          i,
          i - segments - 2,
          i - segments - 1,
        );
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function CourseMiniature({order}:{order:number}) {
  const geometry=useMemo(()=>{
    const b=new Scenery();
    if(order===1){
      for(const x of [-10,-7,-4,0,4,8,11]){
        const z= Math.abs(x) > 8 ? -1 : -7;
        const h=14-Math.abs(x)*.63+3*Math.sin(x*5);
        const y=surface(order,x,z);
        b.box("#0d3628",[x,y+h/2-1,z],[2.5,h+2,2.52]);
        b.box("#2bff76",[x,y+h,z],[2.54,.18,2.58]);
        for(let i=0;i<5;i++)
          b.box("#3bff96",[x,y+h-i*1.14-1,z+1.3],[1.84,.22,.1]);
      }
    }else if(order===2){
      neuron(b,[-5,18,-6],1.22,7);
      neuron(b,[8,11,0],.79,18);
      neuron(b,[-9,7,5],.69,23);
      b.strand([[-9,7,5],[-5,10,2],[-7,15,-3],[-5,18,-6],[2,15,-4],[8,11,0]],.5,.39,"#ffca91","#e24673");
    }else{
      for(const s of [-1,1]){
        for(const [x,z,w,d] of [[10,0,1.42,20],[6,9,7,1.42],[6,-8,7,1.42],
          [6,4,1.4,6],[8,0,4,1.4],[4,-3,4,1.4],[3,-5,1.4,5]]){
          const y=surface(order,x*s,z)+2.5;
          b.box("#12545a",[s*x,y-1.92,z],[w,4,d]);
          b.box("#efbd62",[s*x,y,z],[w+.08,.28,d+.08]);
        }
      }
    }
    return b.finish();
  },[order]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial vertexColors /></mesh>;
}

export const HubIsland = memo(function HubIsland({ order }: { order: number }) {
  const g = useMemo(() => islandGeometry(order), [order]),
    plan = hubPlan(order);
  const trees = useMemo(
    () =>
      plan.trees
        .filter(
          ([x, z]) =>
            Math.max(
              Math.abs(surface(order, x + 0.5, z) - surface(order, x - 0.5, z)),
              Math.abs(surface(order, x, z + 0.5) - surface(order, x, z - 0.5)),
            ) < 1.1,
        )
        .map(([x, z]): Point3 => [x, surface(order, x, z) - 0.2, z]),
    [plan, order],
  );
  useEffect(() => () => g.dispose(), [g]);
  const road = useMemo(
    (): WorldPath => ({
      id: `hub-court-${order}`,
      from: "",
      to: "",
      regionIndex: 0,
      kind: "road",
      points: Array.from({ length: 18 }, (_, i): Point3 => {
        const z = 15 - i * 0.75,
          x = Math.sin(i * 0.25) * 1.5;
        return [x, surface(order, x, z) + 0.65, z];
      }),
    }),
    [order],
  );
  return (
    <group name={`handcrafted-subject-island:${order}`}>
      <mesh geometry={g} receiveShadow castShadow>
        {order===1 ? <SimulationSurface/> : order===4 ? <meshStandardMaterial vertexColors roughness={.96} side={2}/> : <StoneMaterial vertexColors bumpScale={0.28} side={2} />}
      </mesh>
      {order === campusArtOrder ? (
        <>
          <MedicalCampusBuilding program="clinic" position={[-4, surface(order, -4, 2), 2]} scale={1.18} simple />
          <MedicalCampusBuilding program="imaging" district={1} position={[5, surface(order, 5, -4), -4]} scale={.92} simple />
          <Forest spots={trees} seed={120} order={order} />
        </>
      ) : order === 9 ? (
        <>
          <ScriptHouse index={3} scale={1.36} position={[0, surface(order, 0, 2), 2]} archive />
          <InscriptionStele index={0} position={[-6, surface(order, -6, -5), -5]} scale={.9} rotation={.2} />
          <InscriptionStele index={6} position={[6.5, surface(order, 6.5, -3), -3]} scale={.8} rotation={-.25} />
        </>
      ) : order === 7 ? (
        <>
          <TechnologyFacility kind="coil" position={[-3, surface(7,-3,3),3]} scale={1.4} />
          <TechnologyFacility kind="sensor" position={[6,surface(7,6,-3),-3]} scale={1.13} cool />
          <TechnologyFacility kind="relay" position={[-6,surface(7,-6,-5),-5]} scale={.74} cool />
        </>
      ) : <><ArchitectureModel
        order={order}
        landmark
        position={[-0.7, surface(order, -0.7, 3), 3]}
        scale={0.9}
        rotation={plan.rotation}
      />
      <ArchitectureModel
        order={order}
        position={[
          order === 5 ? -7 : 6,
          surface(order, order === 5 ? -7 : 6, -4),
          -4,
        ]}
        scale={0.6}
        variant={2}
        rotation={-0.1}
      />
      {order===1 || order===2 || order===5 ? <CourseMiniature order={order}/> : <Forest
        spots={trees}
        order={order}
        pine={order === 4}
        seed={order * 28}
      />}
      </>}
      <Trail path={road} order={order} />
    </group>
  );
});

