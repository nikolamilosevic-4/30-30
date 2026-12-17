import { memo, useMemo } from "react";
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  MeshStandardMaterial,
  MeshBasicMaterial,
  SRGBColorSpace,
  TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { campusDistrict, type CampusProgram } from "./campus-design";
import { noPick } from "./interaction";
import type { Point3 } from "./world-layout";

const programs = {
  clinic: { sign: "CLINIC", width: 7.5, height: 5.7, depth: 6.0 },
  assessment: { sign: "ASSESSMENT", width: 7.6, height: 4.6, depth: 6.4 },
  imaging: { sign: "MRI / PET", width: 8.5, height: 4.7, depth: 6.0 },
  lab: { sign: "NEUROPATHOLOGY", width: 8.9, height: 5.2, depth: 6.1 },
  molecular: { sign: "MOLECULAR LAB", width: 7.1, height: 6.4, depth: 6.4 },
  archive: { sign: "RESEARCH LIBRARY", width: 8.2, height: 5.35, depth: 6.3 },
  garden: { sign: "CARE PAVILION", width: 8.0, height: 4.8, depth: 6.2 },
  workshop: { sign: "CASE STUDIES", width: 8.6, height: 4.8, depth: 6.4 },
  activity: { sign: "BLENDED ACTIVITY", width: 7.7, height: 4.5, depth: 5.3 },
  exam: { sign: "EXAMINATION HALL", width: 10.1, height: 6.1, depth: 7.0 },
};

const models = new Map<string, (BufferGeometry | null)[]>();
const placards = new Map<string, CanvasTexture>();

function architecture(program: CampusProgram, simple: boolean) {
  const key = `${program}:${simple}`;
  const previous = models.get(key);
  if (previous) return previous;
  const { width, height, depth } = programs[program];
  const groups: BufferGeometry[][] = [[], [], [], [], [], []];
  const [stone, metal, glass, light, timber, plants] = groups;
  const box = (set: BufferGeometry[], dimensions: Point3, position: Point3, radius = 0, yaw = 0) => {
    const shape = radius && !simple
      ? new RoundedBoxGeometry(...dimensions, 2, radius)
      : new BoxGeometry(...dimensions).toNonIndexed();
    if (shape.getAttribute("uv") && shape.index) {
      const flat = shape.toNonIndexed();
      shape.dispose();
      set.push(flat.rotateY(yaw).translate(...position));
    } else {
      set.push(shape.rotateY(yaw).translate(...position));
    }
  };
  const front = 2.85;
  const rear = front - depth;
  const center = (front + rear) / 2;
  box(stone, [width + 0.6, .35, depth + 0.8], [0, .1, center], .14);
  box(stone, [width, height, depth], [0, height / 2 + .24, center], program === "assessment" ? .55 : .18);
  box(metal, [width + .36, .34, depth + .35], [0, height + .25, center], .12);
  box(stone, [width + .18, .16, depth + .18], [0, height + .47, center], .07);
  const canopyWidth = program === "exam" ? 6.4 : 3.55;
  box(metal, [canopyWidth, .19, 1.65], [0, 3.0, front + .32], .09);
  box(light, [canopyWidth - .35, .065, .29], [0, 2.89, front + .81], .02);
  box(glass, [2.4, 2.45, .11], [0, 1.42, front + .04], .09);
  for (const x of [-1.2, 0, 1.2]) box(metal, [.07, 2.45, .13], [x, 1.42, front + .12]);
  box(metal, [2.55, .1, .12], [0, 2.68, front + .11]);
  for (let step = 0; step < 3; step++) {
    box(stone, [3.16 + step * .14, .15, .81], [0, .13 - step * .10, front + .31 + step * .27], .04);
  }
  box(glass, [width - .85, 1.4, .11], [0, height - 1.25, front + .05], .09);
  box(glass, [width - 1.2, 1.45, .11], [0, height - 1.35, rear - .06], .06);
  for (const side of [-1, 1]) {
    const flank = side * (width / 2 + .05);
    box(glass, [.12, 1.58, depth - 1], [flank, height - 1.44, center], .04);
    box(light, [.08, .10, depth - 1.06], [flank + side * .11, height - 2.31, center]);
    box(glass, [1.32, 1.8, .15], [side * (width / 2 - 1.06), 1.42, front + .09], .04);
    box(timber, [.38, 2.4, .19], [side * (width / 2 - .22), 1.43, front + .08], .05);
    for (let bay = 1; bay <= (simple ? 3 : 7); bay++) {
      const z = rear + .5 + bay * (depth - 1) / (simple ? 4 : 8);
      box(metal, [.21, 1.8, .085], [flank + side * .11, height - 1.44, z]);
    }
  }
  for (let bay = 1; bay <= (simple ? 4 : 8); bay++) {
    const x = -width / 2 + .38 + bay * (width - .76) / (simple ? 5 : 9);
    box(metal, [.072, 1.49, .19], [x, height - 1.25, front + .08]);
  }

  if (program === "clinic" || program === "exam") {
    const tierWidth = program === "exam" ? 6.4 : 3.85;
    box(stone, [tierWidth, 2.3, depth - 1.2], [-width * .11, height + 1.29, center - .4], .21);
    box(glass, [tierWidth - .7, 1.57, .15], [-width * .11, height + 1.28, front - .92], .19);
    box(metal, [tierWidth + .45, .3, depth - .83], [-width * .11, height + 2.46, center - .4], .13);
    for (const side of [-1, 1]) box(timber, [.21, 2.15, .3], [side * tierWidth * .4 - width * .11, height + 1.36, front - .86]);
    box(stone, [2.4, height - 1.5, 3.8], [width / 2 + .75, (height - 1.5) / 2, rear + 1.76], .26);
    box(glass, [2.1, 1.2, .14], [width / 2 + .8, height - 2.64, rear + 3.72], .1);
    box(metal, [2.55, .22, 3.9], [width / 2 + .75, height - 1.35, rear + 1.76], .08);
  } else if (program === "imaging" || program === "molecular") {
    const radius = program === "imaging" ? 1.92 : 1.57;
    const stackHeight = program === "imaging" ? 1.35 : 2.65;
    for (const [parts, top, bottom, h, y] of [
      [metal, radius + .22, radius + .22, .21, height + .65],
      [glass, radius, radius, stackHeight, height + .8 + stackHeight / 2],
      [stone, radius + .18, radius + .08, .26, height + stackHeight + .95],
    ] as const) {
      parts.push(new CylinderGeometry(top, bottom, h, 24).toNonIndexed().translate(0, y, center));
    }
    if (program === "imaging") {
      light.push(new TorusGeometry(1.34, .065, 6, 32).toNonIndexed().translate(0, height + 1.45, center + radius - .03));
      metal.push(new TorusGeometry(1.54, .12, 6, 32).toNonIndexed().translate(0, height + 1.45, center + radius - .04));
    } else {
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5;
        box(metal, [.065, stackHeight, .075], [Math.cos(angle) * radius, height + .8 + stackHeight / 2, center + Math.sin(angle) * radius]);
      }
    }
  } else if (program === "assessment" || program === "garden") {
    box(metal, [width - 1, .19, depth - 1], [0, height + .68, center], .24);
    box(glass, [width - 1.72, .84, depth - 1.68], [0, height + 1.19, center], .35);
    if (program === "garden") {
      for (const side of [-1, 1]) {
        const roof = new BoxGeometry((width - 1.25) / 2, .13, depth - 1.38)
          .toNonIndexed().rotateZ(side * -.2)
          .translate(side * width * .19, height + 1.75, center);
        glass.push(roof);
      }
      box(metal, [.14, .16, depth - 1.34], [0, height + 2.11, center], .05);
    } else {
      box(metal, [width - 1.6, .16, depth - 1.65], [0, height + 1.65, center], .11);
      box(timber, [.23, 3.5, depth - .9], [-width / 2 - .18, 1.94, center - .15], .12);
      box(stone, [2.7, .27, 3.4], [-width / 2 + .24, 3.7, rear + 1.65], .18);
    }
    for (const x of [-2.7, -1.35, 0, 1.35, 2.7]) {
      box(stone, [.095, 1.04, depth - 1.51], [x, height + 1.17, center], .03);
      box(plants, [.76, .2, .54], [x, height + .86, front - .43], .1);
    }
  } else if (program === "activity") {
    // A tall, lit entrance frame makes the activity pavilions readable from the road.
    for (const side of [-1, 1]) {
      box(metal, [.56, 4.65, 1.08], [side * 2.67, 2.29, front + .31], .1);
      box(light, [.17, 3.85, .09], [side * 2.67, 2.45, front + .87], .03);
      box(timber, [1.01, .20, depth - .32], [side * 2.2, height + .68, center], .07);
    }
    box(metal, [6.02, .38, 1.23], [0, 4.53, front + .29], .13);
    box(glass, [3.4, .18, 3.46], [0, height + .72, center - .16], .13);
  } else {
    for (const x of [-2.7, 0, 2.7]) {
      box(metal, [1.87, .31, depth - 1.63], [x, height + .66, center], .09, program === "workshop" ? .16 : 0);
      box(glass, [1.55, .15, depth - 2.0], [x, height + .84, center], .06, program === "workshop" ? .16 : 0);
      for (let row = 0; row < 5; row++) box(light, [1.38, .025, .04], [x, height + .93, rear + 1.17 + row * .68]);
    }
    if (program === "archive")
      for (let i = 0; i < 12; i++) box(timber, [.11, 1.94, .36], [-3.6 + i * .65, height - 1.24, front + .19], .03, -.2);
    if (program === "lab") {
      box(metal, [2.65, height + 1.5, 3.1], [width / 2 - .9, (height + 1.5) / 2, rear + 1.08], .22);
      box(glass, [1.73, height - 1.15, .14], [width / 2 - .9, height * .63, rear + 2.71], .18);
      for (let band = 0; band < 4; band++)
        box(stone, [2.68, .14, 3.15], [width / 2 - .9, 1.9 + band * 1.35, rear + 1.08], .04);
    }
  }

  const merged = groups.map((parts) => {
    if (!parts.length) return null;
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    return geometry;
  });
  models.set(key, merged);
  return merged;
}

function signTexture(program: CampusProgram, district: number, activity?: number) {
  const key = `${program}:${district}:${activity ?? ""}`;
  const previous = placards.get(key);
  if (previous) return previous;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 85;
  const ctx = canvas.getContext("2d")!;
  const color = campusDistrict(district);
  ctx.fillStyle = color.metal;
  ctx.fillRect(0, 0, 512, 85);
  ctx.fillStyle = color.accent;
  ctx.fillRect(0, 0, 9, 85);
  ctx.fillStyle = "#f4f8f4";
  ctx.font = "600 34px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(activity ? `${programs[program].sign} ${activity}` : programs[program].sign, 256, 46, 462);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  placards.set(key, texture);
  return texture;
}

const districtMaterials = [0, 1, 2].map((district) => {
  const color = campusDistrict(district);
  return [
    new MeshStandardMaterial({ color: color.facade, roughness: .54 }),
    new MeshStandardMaterial({ color: color.metal, roughness: .42, metalness: .48 }),
    new MeshStandardMaterial({ color: color.glass, roughness: .22, metalness: .38, emissive: color.glass, emissiveIntensity: .12 }),
    new MeshStandardMaterial({ color: color.accent, emissive: color.accent, emissiveIntensity: .68, roughness: .32 }),
    new MeshStandardMaterial({ color: "#ac8460", roughness: .68 }),
    new MeshStandardMaterial({ color: color.foliage, roughness: .94 }),
  ];
});
const activityLights = ["#9be9ff", "#ffcb81", "#d0b1ff", "#9de8b0", "#ffad9a"].map(
  (color) => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .65 }),
);

let shadowMaterial: MeshBasicMaterial | undefined;
function groundShadow() {
  if (shadowMaterial) return shadowMaterial;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 8, 32, 32, 32);
  gradient.addColorStop(0, "rgba(12,44,41,0.54)");
  gradient.addColorStop(.58, "rgba(12,44,41,0.37)");
  gradient.addColorStop(1, "rgba(12,44,41,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  shadowMaterial = new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false });
  return shadowMaterial;
}

export const MedicalCampusBuilding = memo(function MedicalCampusBuilding({
  program,
  district = 0,
  position,
  scale = 1,
  simple = false,
  activity,
}: {
  program: CampusProgram;
  district?: number;
  position?: Point3;
  scale?: number;
  simple?: boolean;
  activity?: number;
}) {
  const normalized = Math.max(0, district) % districtMaterials.length;
  const pieces = useMemo(() => architecture(program, simple), [program, simple]);
  return (
    <group name={`medical-campus-building:${program}`} position={position} scale={scale} dispose={null}>
      {pieces.map((geometry, index) => geometry && (
        <mesh key={index} geometry={geometry} material={activity && index === 3 ? activityLights[(activity - 1) % activityLights.length] : districtMaterials[normalized][index]} castShadow={index < 3} receiveShadow />
      ))}
      {!simple && (
        <>
          <mesh position={[0, -.07, -.15]} rotation={[-Math.PI / 2, 0, 0]} material={groundShadow()} raycast={noPick}>
            <planeGeometry args={[programs[program].width + 4.7, programs[program].depth + 4.4]} />
          </mesh>
        </>
      )}
      {(!simple || activity) && (
        <mesh position={[0, activity ? 3.39 : 3.27, activity ? 3.06 : 2.99]}>
          <planeGeometry args={[activity ? 4.68 : 3.5, .57]} />
          <meshBasicMaterial map={signTexture(program, normalized, activity)} />
        </mesh>
      )}
    </group>
  );
});
