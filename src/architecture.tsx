import { memo, useMemo, useRef } from "react";
import {
  Group,
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { artFor, StoneMaterial, useMaterialCleanup } from "./art-direction";
import type { Point3 } from "./world-layout";

// Each course has a shared architectural kit with small variations by topic.
// Geometry is shared between destinations; the enclosing checkpoint owns its ID.
const cache = new Map<string, BufferGeometry[]>();
function model(
  order: number,
  variant: number,
  landmark: boolean,
  simple: boolean,
) {
  const key = `${order}:${variant}:${landmark}:${simple}`;
  if (cache.has(key)) return cache.get(key)!;
  const parts: BufferGeometry[][] = [[], [], [], [], []];
  const add = (bucket: number, g: BufferGeometry, p: Point3, angle = 0) =>
    parts[bucket].push(g.rotateY(angle).translate(...p));
  const box = (b: number, p: Point3, s: Point3, a = 0) =>
    add(b, new BoxGeometry(...s), p, a);
  const cylinder = (
    b: number,
    p: Point3,
    radius: number,
    height: number,
    top = radius,
    sides = 16,
  ) => add(b, new CylinderGeometry(top, radius, height, sides), p);
  const arch = (x: number, y: number, z: number, radius: number, angle = 0) => {
    add(0, new TorusGeometry(radius, 0.28, 8, 24, Math.PI), [x, y, z], angle);
    for (const sign of [-1, 1])
      box(
        0,
        [
          x + Math.cos(angle) * radius * sign,
          y / 2,
          z - Math.sin(angle) * radius * sign,
        ],
        [0.55, y, 0.65],
      );
  };
  const roof = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
  ) => {
    const g = new CylinderGeometry(0, 1, h, 4, 1)
      .rotateY(Math.PI / 4)
      .scale(w / 1.414, 1, d / 1.414);
    add(1, g, [x, y, z]);
    box(2, [x, y - h / 2, z], [w * 1.04, 0.12, d * 1.04]);
  };
  const windows = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    count: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const xx = x + (i - (count - 1) / 2) * 1.15;
      box(4, [xx, y, z], [width + 0.17, height + 0.18, 0.1]);
      box(3, [xx, y, z + 0.06], [width, height, 0.1]);
      if (!simple) {
        box(2, [xx, y, z + 0.13], [0.055, height, 0.08]);
        box(2, [xx, y, z + 0.13], [width, 0.055, 0.08]);
        box(
          0,
          [xx, y - height / 2 - 0.12, z + 0.05],
          [width + 0.3, 0.15, 0.35],
        );
      }
    }
  };
  // Open arrival court and entrance stair: the explorer is never inside a wall.
  cylinder(0, [0, -0.5, 0], 4.1, 0.6, 4.1, 40);
  cylinder(0, [0, -0.15, 0], 3.8, 0.16, 3.8, 40);
  for (let i = 0; i < 3; i++)
    box(0, [0, -0.38 + i * 0.14, 3.6 - i * 0.28], [2.8, 0.17, 0.45]);
  if (order === 1) {
    // Split terminal, vertical light slits and concentric emerald gateways.
    for(const s of [-1,1]){
      const x=2.27*s, h=5.1+(variant===s+1 ? 2 : 1);
      box(1,[x,h/2,-1.15],[1.68,h,3.8]);
      box(2,[x,h+.11,-1.15],[1.94,.23,4]);
      box(3,[x+s*.49,h/2,.77],[.095,h-.28,.08]);
      for(let j=0;j<(simple ? 3 : 7);j++){
        box(3,[x-.23*s,.8+j*.56,.8],[.6,.105,.08]);
        box(2,[x+s*.856,.8+j*.56,-1.47],[.08,.12,2.1]);
      }
    }
    box(0,[0,4.32,-1],[3.56,1.1,3.5]);
    box(4,[0,2,-2.16],[3,4,.32]);
    for(let i=0;i<3;i++){
      const z=1.1-i*1.1;
      for(const s of [-1,1])box(3,[1.34*s,1.86,z],[.115,3.72,.12]);
      box(3,[0,3.72,z],[2.78,.12,.12]);
    }
    for(const s of [-1,1])add(3,new BoxGeometry(.9,.13,.11).rotateZ(-s*.95),[s*.62,4.37,.82]);
    box(3,[0,4.11,.82],[.52,.11,.08]);
    cylinder(2,[0,-.04,0],3.72,.12,3.72,8);
  } else if (order === 2) {
    // Layered cell bodies cradle a luminous nucleus, with a folded entry membrane.
    const orb=(b:number,p:Point3,w:number,h:number,d:number,a=0)=>
      add(b,new SphereGeometry(1,simple?12:20,simple?8:14).scale(w,h,d).rotateZ(a),p);
    orb(1,[0,2.41,-1.53],2.96,2.94,2.32);
    orb(3,[0,5.17,-1.38],1.28,1.26,1.28);
    for(const s of [-1,1]){
      orb(0,[2.08*s,2.3,-1.2],.91,3.41,1.84,.4*s);
      orb(2,[2.53*s,1.05,-.36],.69,2.35,1.54,.74*s);
      const h=variant===1?6.3:5.82;
      orb(2,[1.66*s,h-1.11,-2.11],.33,2.1,.37,-.43*s);
      orb(3,[2.46*s,h+.69,-2.11],.39,.4,.4);
      orb(0,[1.43*s,1.15,.68],.39,1.66,.47,.29*s);
    }
    orb(4,[0,.72,.67],1.14,1.9,.37);
    add(0,new TorusGeometry(1.19,.25,8,28,Math.PI),[0,1.52,1.04]);
    add(3,new TorusGeometry(.9,.08,6,24,Math.PI),[0,1.44,1.11]);
  } else if (order === 3) {
    // Treasury with a shell relief, Doric columns and tiled pediment.
    box(0,[0,1.95,-2.43],[5.2,4,2.28]);
    box(4,[0,1.65,-1.25],[2.56,3.26,.14]);
    for(const x of [-2.56,-1.42,1.42,2.56]){
      cylinder(0,[x,2.31,.55],.41,4.22,.31,14);
      cylinder(0,[x,.16,.55],.55,.37);
      cylinder(2,[x,4.2,.55],.39,.22);
      box(0,[x,4.44,.55],[1.08,.3,1.03]);
    }
    box(0,[0,4.86,-1.1],[6.62,.68,5.32]);
    box(2,[0,4.91,1.58],[6.49,.21,.07]);
    const pitch=.38+variant*.045;
    for(const s of [-1,1]){
      const a=-s*pitch;
      add(1,new BoxGeometry(3.92,.34,5.85).rotateZ(a),[1.69*s,5.24+pitch*1.74,-1.08]);
    }
    for(let j=0;j<6;j++)box(0,[0,5.26+pitch*.48*j,-1.1],[5.55-j*.96,pitch*.5,5.26]);
    add(2,new TorusGeometry(.84,.16,7,24),[0,2,-1.02]);
    for(let j=0;j<3;j++)
      add(3,new TorusGeometry(.18+j*.16,.071,6,18,Math.PI).rotateZ(Math.PI*j),[0,2+(j%2)*.14,-.96]);
    if(!simple)for(let j=-5;j<=5;j++)box(0,[j*.56,4.88,1.62],[.19,.44,.17]);
  } else if (order === 4) {
    // High alpine refuge with pitched snow roof, timber beams and chimney.
    box(0,[0,1.78,-1.25],[5.47,3.7,4.68]);
    for(const x of [-2.62,-.91,.91,2.62])box(2,[x,1.87,1.16],[.24,3.77,.27]);
    box(2,[0,3.62,-1.24],[5.75,.4,4.99]);
    box(4,[0,1.19,1.16],[1.48,2.47,.18]);
    for(const s of [-1,1]){
      windows(1.77*s,2,1.19,.79,1.17,1);
      add(1,new BoxGeometry(4.66,.37,5.82).rotateZ(-s*.74),[1.65*s,5,-1.28]);
      add(0,new BoxGeometry(4.47,.15,5.69).rotateZ(-s*.74),[1.71*s,5.28,-1.28]);
    }
    for(let j=0;j<6;j++)box(2,[0,4+.39*j,-1.25],[4.92-.83*j,.39,4.83]);
    windows(0,4.53,1.22,.78,.85,1);
    const x=variant===1?-1.98:1.98;
    box(0,[x,5.26,-2.56],[.8,2.83,.93]);
    box(2,[x,6.73,-2.56],[1.03,.22,1.09]);
  } else if (order === 6) {
    // Glazed field stations, open lookouts and woodland lodges share a court.
    const lodge = variant === 1;
    const gallery = variant === 2;
    const height = gallery ? 3.05 : 3.73;
    box(0, [0, height / 2, -2.35], [gallery ? 6.2 : 5.78, height, 3.5]);
    if (lodge) {
      for (const side of [-1, 1]) {
        add(1, new BoxGeometry(3.84, .19, 4.45).rotateZ(-side * .46), [side * 1.65, height + .74, -2.35]);
        for (let i = 0; i < 9; i++)
          box(2, [side * (i * .34 + .16), height + 1.75 - i * .17, -.12], [.09, .12, .2]);
      }
      box(2, [0, height + 1.65, -2.35], [.18, .24, 4.58]);
    } else {
      roof(0, height + .78, -2.35, 6.85, 4.55, gallery ? 1.56 : 1.9);
    }
    box(2, [0, height - .04, -.57], [6.05, .24, .26]);
    windows(0, height - .91, -.57, .88, 1.14, 4);
    for (const x of [-2.7, -1.12, 1.12, 2.7]) {
      box(2, [x, height / 2, -.56], [.16, height, .16]);
      box(0, [x, .24, -.55], [.38, .45, .34]);
    }
    if (!lodge) {
      const towerX = gallery ? -2.7 : 2.7;
      cylinder(0, [towerX, 2.2, -3.55], 1.1, 4.5, 0.95, 12);
      box(2, [towerX, 4.56, -3.55], [2.4, 0.35, 2.4]);
      for (const x of [-0.95, 0.95])
        for (const z of [-0.95, 0.95])
          box(2, [towerX + x, 5.2, -3.55 + z], [0.19, 1.28, 0.19]);
      roof(towerX, 6.45, -3.55, 2.75, 2.75, 1.3);
    } else {
      box(0, [2.18, height + 1.2, -2.9], [.69, 2.41, .83]);
      box(2, [2.18, height + 2.43, -2.9], [.86, .22, 1]);
    }
    arch(0, 1.45, 0.12, 0.93);
    box(4, [0, 0.85, -0.52], [1.52, 1.82, 0.13]);
  } else {
    // The gateway repeats the intersecting right angles of the labyrinth.
    box(4,[0,1.95,-2.6],[5.42,4,1.65]);
    for(const s of [-1,1]){
      box(0,[2.1*s,2.3,-1.2],[1.64,4.8,4.17]);
      box(1,[2.1*s,4.75,-1.2],[1.9,.43,4.5]);
      for(const j of [0,1,2]){
        box(2,[s*(1.34+j*.5),2.21-j*.37,.96],[.12,4.44-j*.74,.16]);
        box(2,[s*(.68+j*.245),4.37-j*.74,.97],[1.42+j*.49,.14,.16]);
      }
    }
    box(1,[0,4.14,-1],[3.1,1.43,3.75]);
    for(let j=0;j<3;j++){
      box(j===1?2:0,[0,5.16+j*.47,-1.12],[6.45-j*1.24,.47,4.91-j*.86]);
    }
    add(3,new BoxGeometry(1.04,1.04,.35).rotateZ(Math.PI/4),[0,4.94,1.42]);
    for(const j of [-1,1])box(3,[j*1.21,1.39,-1.36],[.12,2.9,.14]);
  }
  if (!simple && order !== 1 && order !== 2 && order !== 5) {
    for (const x of [-3.1, 3.1]) {
      cylinder(2, [x, 1.3, 2.1], 0.1, 2.7, 0.08, 8);
      box(2, [x, 2.7, 2.1], [0.42, 0.15, 0.42]);
      box(3, [x, 3, 2.1], [0.27, 0.5, 0.27]);
      roof(x, 3.35, 2.1, 0.6, 0.6, 0.3);
    }
    // Cornice, stair edging and a banner give human scale to each arrival court.
    for (const s of [-1, 1]) box(0, [s * 3.4, 0.35, 0.7], [0.45, 0.8, 2]);
  }
  if (landmark && order !== 1 && order !== 2 && order !== 5) {
    for (const x of [-6.4, 6.4]) {
      box(0, [x, 2.8, -3], [4.1, 5.7, 6.6]);
      roof(x, 6.7, -3, 4.9, 7.4, 2.2);
      windows(x, 3.1, 0.36, 0.6, 1.8, 3);
      for (let i = 0; i < 3; i++)
        box(0, [x, -0.6 - i * 0.3, 0], [5 + i * 0.7, 0.5, 9 + i * 0.8]);
    }
    for (const s of [-1, 1]) {
      cylinder(0, [s * 8.6, 3, -5.8], 1.1, 6.5, 0.95);
      cylinder(1, [s * 8.6, 7, -5.8], 1.45, 1.6, 0.08);
    }
  }
  const result = parts.map((list) => {
    if (!list.length) return new BufferGeometry();
    const merged = mergeGeometries(list)!;
    list.forEach((g) => g.dispose());
    return merged;
  });
  cache.set(key, result);
  return result;
}
export const ArchitectureModel = memo(function ArchitectureModel({
  order,
  variant = 0,
  landmark = false,
  simple = false,
  position = [0, 0, 0],
  scale = 1,
  rotation = 0,
  lit = true,
}: {
  order: number;
  variant?: number;
  landmark?: boolean;
  simple?: boolean;
  position?: Point3;
  scale?: number;
  rotation?: number;
  lit?: boolean;
}) {
  const root = useRef<Group>(null);
  useMaterialCleanup(root);
  const art = artFor(order),
    trim = ["", "#158055", "#b85175", "#ba813e", "#703924", "#ac6529"][order] || "#746346",
    light = order === 1 ? "#35ff87" : order === 2 ? "#ffd489" : "#f6c275",
    geometries = useMemo(
      () => model(order, variant % 3, landmark, simple),
      [order, variant, landmark, simple],
    );
  return (
    <group
      position={position}
      scale={scale}
      rotation={[0, rotation, 0]}
      dispose={null}
      name={`authored-architecture:${order}`}
      ref={root}
    >
      {geometries.map(
        (g, i) =>
          g.getAttribute("position") && (
            <mesh key={i} geometry={g} castShadow={i !== 3} receiveShadow>
              {i === 0 && order !== 1 && order !== 2 && order !== 4 ? (
                <StoneMaterial color={art.stone} />
              ) : (
                <meshStandardMaterial
                  color={
                    i === 0 ? order === 4 ? "#dde9ed" : art.stone : i === 1
                      ? order === 6 ? ["#a76142", "#517254", "#84653d"][variant % 3] : art.roof
                      : i === 2
                        ? trim
                        : i === 3
                          ? lit
                            ? order === 1 || order === 2 ? light : "#e6ba71"
                            : "#4e646a"
                          : "#293335"
                  }
                  metalness={i === 1 || i === 2 ? 0.35 : 0}
                  roughness={i === 3 ? 0.35 : 0.78}
                  emissive={i === 3 && lit ? light : "#000000"}
                  emissiveIntensity={i === 3 && lit ? order === 1 ? 2 : 0.7 : 0}
                />
              )}
            </mesh>
          ),
      )}
    </group>
  );
});
