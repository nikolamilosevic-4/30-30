import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  CatmullRomCurve3,
  Vector3,
  Shape,
  ExtrudeGeometry,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { avatarFor } from "./avatars";

type P = [number, number, number];
type Section = [number, number, number, number, number];
const TAU = Math.PI * 2;
const signedPow = (x: number, p: number) => Math.sign(x) * Math.abs(x) ** p;

/** Closed control surfaces with welded seams and continuous normals. */
function surface(
  fn: (u: number, v: number) => P,
  columns = 48,
  rows = 32,
  flip = false,
) {
  const xyz: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) xyz.push(...fn(i / columns, j / rows));
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const a = j * (columns + 1) + i,
        b = a + columns + 1;
      indices.push(
        ...(flip
          ? [a, a + 1, b, b, a + 1, b + 1]
          : [a, b, a + 1, b, b + 1, a + 1]),
      );
    }
  const raw = new BufferGeometry();
  raw.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  raw.setIndex(indices);
  const g = mergeVertices(raw, 0.00001);
  raw.dispose();
  g.computeVertexNormals();
  return g;
}
/** Broad cheek planes and soft corners rather than a sphere head. */
function cushion(size: P, roundness = 0.72) {
  return surface((u, v) => {
    const phi = u * TAU,
      theta = Math.PI * (v - 0.5),
      c = signedPow(Math.cos(theta), roundness);
    return [
      size[0] * c * signedPow(Math.cos(phi), roundness),
      size[1] * signedPow(Math.sin(theta), roundness),
      size[2] * c * signedPow(Math.sin(phi), roundness),
    ];
  });
}
/** Hand-authored sections interpolate into one seamless molded silhouette. */
function loft(sections: Section[], radial = 48, length = 48) {
  const center = new CatmullRomCurve3(
    sections.map((s) => new Vector3(s[0], s[1], s[2])),
  );
  const radii = new CatmullRomCurve3(
    sections.map((s) => new Vector3(s[3], s[4], 0)),
  );
  return surface(
    (u, v) => {
      const p = center.getPoint(v),
        r = radii.getPoint(v),
        t = u * TAU,
        tangent = center.getTangent(v);
      const side = new Vector3()
        .crossVectors(
          tangent,
          Math.abs(tangent.z) > 0.95
            ? new Vector3(1, 0, 0)
            : new Vector3(0, 0, 1),
        )
        .normalize();
      const depth = new Vector3().crossVectors(side, tangent).normalize();
      return p
        .addScaledVector(side, Math.cos(t) * Math.max(0, r.x))
        .addScaledVector(depth, Math.sin(t) * Math.max(0, r.y))
        .toArray() as P;
    },
    radial,
    length,
  );
}
function stroke(points: P[], radius: number) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const frames = curve.computeFrenetFrames(32, false);
  return surface(
    (u, v) => {
      const p = curve.getPointAt(v),
        i = Math.min(32, Math.round(v * 32)),
        a = u * TAU;
      const taper = Math.max(0.12, Math.sin(Math.PI * v) ** 0.18);
      p.addScaledVector(
        frames.normals[i],
        Math.cos(a) * radius * taper,
      ).addScaledVector(frames.binormals[i], Math.sin(a) * radius * taper);
      return p.toArray() as P;
    },
    16,
    32,
    true,
  );
}
function emblem(points: [number, number][], depth = 0.035, bevel = 0.035) {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const g = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    steps: 1,
    curveSegments: 24,
  });
  g.computeVertexNormals();
  return g;
}
const star = (radius: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 + Math.PI / 2,
      r = i % 2 ? radius * 0.46 : radius;
    return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
  });

export function buildAvatarFigure(id: string) {
  const a = avatarFor(id),
    female = a.gender === "Female",
    robe = a.kind === "wizard" || a.kind === "princess",
    space = a.kind === "astronaut",
    knight = a.kind === "knight";
  const root = new Group();
  root.name = `avatar:${a.id}`;
  root.userData.avatarId = a.id;
  const materials = new Map<string, MeshPhysicalMaterial>();
  const vinyl = (color: string, gloss = false) => {
    const key = color + gloss;
    if (!materials.has(key))
      materials.set(
        key,
        new MeshPhysicalMaterial({
          color,
          roughness: gloss ? 0.23 : 0.44,
          metalness: 0,
          clearcoat: gloss ? 0.7 : 0.2,
          clearcoatRoughness: 0.28,
        }),
      );
    return materials.get(key)!;
  };
  const mesh = (
    g: BufferGeometry,
    color: string,
    p: P = [0, 0, 0],
    parent: Group = root,
    rotation: P = [0, 0, 0],
    gloss = false,
  ) => {
    const m = new Mesh(g, vinyl(color, gloss));
    m.position.set(...p);
    m.rotation.set(...rotation);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const soft = (
    p: P,
    size: P,
    color: string,
    parent = root,
    round = 0.8,
    rotation: P = [0, 0, 0],
    gloss = false,
  ) => mesh(cushion(size, round), color, p, parent, rotation, gloss);
  const line = (points: P[], r: number, color: string, parent = root) =>
    mesh(stroke(points, r), color, [0, 0, 0], parent);
  const gold = "#ffd36b",
    ink = "#202c3c",
    cream = "#fff3d9";

  // Compact pear-shaped body, rounded stance and molded mittens.
  for (const s of [-1, 1]) {
    const leg = new Group();
    leg.name = `leg:${s}`;
    leg.position.set(s * 0.245, 0.58, 0);
    root.add(leg);
    soft(
      [0, -0.39, 0.095],
      [0.25, 0.18, 0.35],
      space ? a.accent : knight ? "#a4bacd" : robe ? a.accent : ink,
      leg,
      0.62,
    );
    if (!robe)
      soft(
        [-s * 0.025, -0.12, 0],
        [0.205, 0.34, 0.22],
        space
          ? a.outfit
          : knight
            ? "#8197b3"
            : a.kind === "gym"
              ? "#173d50"
              : a.kind === "surfer"
                ? a.accent
                : "#456b8a",
        leg,
      );
  }
  mesh(
    loft(
      robe
        ? [
            [0, 0.27, 0, 0, 0],
            [0, 0.31, 0, 0.57, 0.41],
            [0, 0.42, 0, 0.59, 0.43],
            [0, 0.85, 0, 0.44, 0.33],
            [0, 1.22, 0, 0.39, 0.3],
            [0, 1.42, 0, 0.27, 0.25],
            [0, 1.46, 0, 0, 0],
          ]
        : [
            [0, 0.49, 0, 0, 0],
            [0, 0.51, 0, 0.31, 0.25],
            [0, 0.67, 0, 0.43, 0.32],
            [0, 1.08, 0, 0.47, 0.32],
            [0, 1.35, 0, 0.37, 0.27],
            [0, 1.44, 0, 0.22, 0.21],
            [0, 1.46, 0, 0, 0],
          ],
    ),
    a.outfit,
  );
  if (a.kind === "gym" || a.kind === "surfer")
    soft([0, 1.39, 0.015], [0.24, 0.12, 0.19], a.skin);
  for (const s of [-1, 1]) {
    const arm = new Group();
    arm.name = `arm:${s}`;
    arm.position.set(s * 0.41, 1.2, 0);
    root.add(arm);
    mesh(
      loft(
        [
          [s * 0.04, 0.12, 0, 0, 0],
          [s * 0.08, 0.1, 0, 0.18, 0.19],
          [s * 0.16, -0.05, 0.015, a.kind === "gym" ? 0.22 : 0.18, 0.18],
          [s * 0.22, -0.28, 0.07, 0.17, 0.17],
          [s * 0.2, -0.44, 0.12, 0.13, 0.14],
          [s * 0.19, -0.49, 0.12, 0, 0],
        ],
        28,
        28,
      ),
      a.kind === "gym" ? a.skin : a.outfit,
      [0, 0, 0],
      arm,
    );
    soft(
      [s * 0.2, -0.47, 0.13],
      [0.16, 0.19, 0.17],
      space ? a.accent : knight ? "#a4bacd" : a.skin,
      arm,
    );
    if (space || a.kind === "gym")
      soft([s * 0.2, -0.31, 0.1], [0.18, 0.075, 0.18], a.accent, arm, 0.62);
    if (knight)
      soft([s * 0.065, 0.035, 0], [0.25, 0.21, 0.25], "#b5cadb", arm, 0.6);
  }

  // Oversized vinyl head. Only two inset dot eyes, blush and a tiny curved smile.
  if (!space) {
    soft([0, 2.035, 0], [0.71, 0.66, 0.59], a.skin, root, 0.75);
    for (const s of [-1, 1]) {
      soft([s * 0.69, 2.02, 0.015], [0.12, 0.17, 0.12], a.skin);
      soft(
        [s * 0.23, 2.06, 0.591],
        [0.052, 0.076, 0.022],
        ink,
        root,
        1,
        [0, 0, 0],
        true,
      );
      soft(
        [s * 0.39, 1.91, 0.558],
        [0.095, 0.045, 0.013],
        female ? "#dd8b83" : "#ca8b76",
        root,
        1,
      );
    }
    line(
      [
        [-0.11, 1.86, 0.594],
        [0, 1.82, 0.614],
        [0.11, 1.86, 0.594],
      ],
      0.018,
      ink,
    );
  }
  // Fitted hair cap with a few sculpted locks; no hair or skin textures.
  if (!space && !knight) {
    mesh(
      surface(
        (u, v) => {
          const theta = u * TAU,
            front = Math.max(0, Math.sin(theta)),
            edge = 1.77 - front * 0.75;
          const phi = v * edge,
            c = signedPow(Math.sin(phi), 0.75);
          return [
            0.735 * c * signedPow(Math.cos(theta), 0.75),
            2.06 + 0.69 * signedPow(Math.cos(phi), 0.75),
            -0.015 + 0.625 * c * signedPow(Math.sin(theta), 0.75),
          ];
        },
        48,
        32,
        true,
      ),
      a.hair,
    );
    if (a.kind === "gym" || a.id === "surfer-male") {
      mesh(
        loft([
          [-0.44, 2.48, 0.29, 0, 0],
          [-0.3, 2.63, 0.32, 0.23, 0.17],
          [0.05, 2.75, 0.22, 0.32, 0.25],
          [0.38, 2.78, 0.07, 0.21, 0.2],
          [0.49, 2.65, 0.04, 0, 0],
        ]),
        a.hair,
      );
      if (a.kind === "gym")
        line(
          [
            [-0.65, 2.39, 0.25],
            [-0.38, 2.44, 0.54],
            [0, 2.45, 0.62],
            [0.38, 2.44, 0.54],
            [0.65, 2.39, 0.25],
          ],
          0.075,
          a.accent,
        );
    }
    if (female) {
      for (const s of [-1, 1])
        mesh(
          loft([
            [s * 0.55, 2.54, -0.06, 0, 0],
            [s * 0.66, 2.35, 0.04, 0.16, 0.25],
            [s * 0.67, 2.01, -0.02, 0.17, 0.22],
            [s * 0.63, 1.65, -0.13, 0.19, 0.18],
            [s * 0.42, 1.52, -0.18, 0.1, 0.14],
            [s * 0.38, 1.58, -0.16, 0, 0],
          ]),
          a.hair,
        );
      if (a.kind === "surfer")
        soft([0.66, 2.65, -0.22], [0.26, 0.28, 0.25], a.hair);
    }
  }
  if (a.kind === "gym") {
    soft([0, 1.08, 0.32], [0.16, 0.17, 0.025], a.accent, root, 0.5);
    const dumbbell = new Group();
    dumbbell.position.set(0.9, 0.77, 0.24);
    dumbbell.rotation.z = 0.18;
    root.add(dumbbell);
    soft([0, 0, 0], [0.34, 0.07, 0.07], "#96bdc9", dumbbell, 0.5);
    for (const s of [-1, 1])
      soft([s * 0.3, 0, 0], [0.14, 0.24, 0.22], "#354f68", dumbbell, 0.55);
  }
  if (a.kind === "wizard") {
    soft(
      [0, 2.6, 0],
      [0.99, 0.105, 0.76],
      a.outfit,
      root,
      0.85,
      [0, 0, -0.045],
    );
    const bend = female ? -1 : 1;
    mesh(
      loft([
        [0, 2.62, 0, 0, 0],
        [0, 2.64, 0, 0.57, 0.5],
        [bend * 0.025, 2.84, 0, 0.48, 0.42],
        [bend * 0.05, 3.14, -0.02, 0.33, 0.31],
        [bend * 0.2, 3.44, -0.025, 0.18, 0.2],
        [bend * 0.42, 3.51, 0.01, 0.095, 0.13],
        [bend * 0.55, 3.37, 0.06, 0.025, 0.05],
        [bend * 0.55, 3.32, 0.08, 0, 0],
      ]),
      a.outfit,
    );
    line(
      [
        [-0.5, 2.75, 0.12],
        [-0.3, 2.76, 0.4],
        [0, 2.78, 0.47],
        [0.3, 2.8, 0.4],
        [0.5, 2.8, 0.12],
      ],
      0.055,
      a.accent,
    );
    mesh(emblem(star(0.13), 0.02, 0.018), gold, [0.05, 2.94, 0.39]);
    if (!female)
      mesh(
        surface((u, v) => {
          const phi = u * TAU,
            theta = Math.PI * (v - 0.5),
            width = 0.31 * (0.65 + 0.35 * v),
            c = Math.cos(theta);
          return [
            width * c * Math.cos(phi),
            1.69 + 0.29 * Math.sin(theta),
            0.56 + 0.14 * c * Math.sin(phi),
          ];
        }),
        "#f0eee3",
      );
    const wand = new Group();
    wand.position.set(0.87, 0.64, 0.24);
    wand.rotation.z = -0.1;
    root.add(wand);
    line(
      [
        [0, 0, 0],
        [0.02, 0.6, 0],
        [0, 1.38, 0],
      ],
      0.045,
      "#97664b",
      wand,
    );
    mesh(
      emblem(star(0.24), 0.065, 0.035),
      female ? "#f8cd65" : "#7fe4d8",
      [0, 1.55, 0],
      wand,
      [0, 0, 0.15],
    );
    soft([0, 1.31, 0.3], [0.08, 0.09, 0.04], gold);
  }
  if (knight) {
    mesh(
      surface(
        (u, v) => {
          const t = u * TAU,
            front = Math.max(0, Math.sin(t)),
            edge = 1.95 - front * 0.9,
            phi = v * edge,
            c = signedPow(Math.sin(phi), 0.75);
          return [
            0.79 * c * signedPow(Math.cos(t), 0.75),
            2.08 + 0.73 * signedPow(Math.cos(phi), 0.75),
            -0.015 + 0.67 * c * signedPow(Math.sin(t), 0.75),
          ];
        },
        48,
        32,
        true,
      ),
      "#a6c1d5",
    );
    line(
      [
        [-0.69, 2.32, 0.28],
        [-0.4, 2.51, 0.52],
        [0, 2.58, 0.59],
        [0.4, 2.51, 0.52],
        [0.69, 2.32, 0.28],
      ],
      0.065,
      "#deebf2",
    );
    mesh(
      loft([
        [0, 2.7, -0.1, 0, 0],
        [0, 2.86, -0.11, 0.12, 0.24],
        [0, 3.08, -0.24, 0.15, 0.23],
        [0, 3.15, -0.5, 0.1, 0.19],
        [0, 3.02, -0.64, 0, 0],
      ]),
      a.accent,
    );
    soft([0, 1.03, 0.32], [0.28, 0.25, 0.06], "#c4d6e5", root, 0.55);
    const shield = new Group();
    shield.position.set(-0.81, 0.8, 0.33);
    shield.rotation.y = -0.16;
    root.add(shield);
    const shieldPoints: [number, number][] = [
      [-0.29, 0.35],
      [0.29, 0.35],
      [0.34, 0.07],
      [0.23, -0.25],
      [0, -0.44],
      [-0.23, -0.25],
      [-0.34, 0.07],
    ];
    mesh(emblem(shieldPoints, 0.08, 0.07), gold, [0, 0, 0], shield);
    const plate = mesh(
      emblem(shieldPoints, 0.025, 0.055),
      a.accent,
      [0, 0, 0.1],
      shield,
    );
    plate.scale.set(0.81, 0.81, 1);
    mesh(emblem(star(0.15), 0.015, 0.02), cream, [0, 0.02, 0.2], shield);
    const sword = new Group();
    sword.position.set(0.84, 0.9, 0.13);
    sword.rotation.z = -0.15;
    root.add(sword);
    soft([0, 0.31, 0], [0.075, 0.42, 0.045], "#d8e6e9", sword, 0.55);
    soft([0, -0.07, 0], [0.22, 0.065, 0.09], gold, sword, 0.5);
    soft([0, -0.21, 0], [0.075, 0.14, 0.08], a.accent, sword, 0.6);
  }
  if (a.kind === "surfer") {
    const board = new Group();
    board.position.set(-0.88, 1.12, -0.02);
    board.rotation.set(0, -0.1, 0.12);
    root.add(board);
    mesh(
      loft([
        [0, -0.96, 0, 0, 0],
        [0, -0.86, 0, 0.19, 0.07],
        [0, -0.55, 0, 0.3, 0.085],
        [0, 0.35, 0, 0.34, 0.08],
        [0, 0.83, 0, 0.23, 0.065],
        [0, 1.07, 0, 0.07, 0.04],
        [0, 1.12, 0, 0, 0],
      ]),
      female ? "#7ad7d0" : "#ffcf83",
      [0, 0, 0],
      board,
    );
    soft([-0.06, 0.06, 0.083], [0.055, 0.87, 0.012], cream, board, 0.7);
    soft([0.06, -0.13, 0.085], [0.032, 0.66, 0.012], a.accent, board, 0.7);
    line(
      [
        [-0.28, 1.34, 0.2],
        [0, 1.28, 0.33],
        [0.28, 1.34, 0.2],
      ],
      0.025,
      cream,
    );
    soft([0.03, 1.27, 0.355], [0.05, 0.08, 0.02], gold);
  }
  if (a.kind === "princess") {
    const crown: [number, number][] = [
      [-0.48, 0],
      [-0.5, 0.28],
      [-0.27, 0.14],
      [0, 0.43],
      [0.27, 0.14],
      [0.5, 0.28],
      [0.48, 0],
    ];
    mesh(emblem(crown, 0.12, 0.04), gold, [0, 2.61, 0.14]);
    soft(
      [0, 2.84, 0.32],
      [0.075, 0.09, 0.035],
      "#f2a6ca",
      root,
      0.85,
      [0, 0, 0],
      true,
    );
    soft([0, 1.31, 0.31], [0.11, 0.09, 0.035], cream);
    line(
      [
        [-0.42, 0.51, 0.24],
        [0, 0.43, 0.43],
        [0.42, 0.51, 0.24],
      ],
      0.035,
      "#d1b2ef",
    );
    soft([0, 0.96, 0.33], [0.16, 0.2, 0.025], "#aa8dd3");
  }
  if (a.kind === "painter") {
    soft(
      [-0.07, 2.69, -0.02],
      [0.8, 0.21, 0.65],
      a.accent,
      root,
      0.78,
      [0, 0, -0.12],
    );
    line(
      [
        [-0.12, 2.83, 0],
        [-0.17, 2.96, 0],
        [-0.12, 2.99, 0],
      ],
      0.045,
      a.accent,
    );
    soft([0, 0.89, 0.324], [0.33, 0.4, 0.03], "#416985", root, 0.55);
    for (const s of [-1, 1])
      line(
        [
          [s * 0.21, 0.98, 0.34],
          [s * 0.25, 1.29, 0.25],
          [s * 0.21, 1.38, 0.14],
        ],
        0.04,
        "#416985",
      );
    soft([0, 0.73, 0.36], [0.16, 0.11, 0.015], "#83a9bf", root, 0.55);
    const palette = new Group();
    palette.position.set(-0.83, 0.77, 0.28);
    palette.rotation.z = -0.16;
    root.add(palette);
    soft([0, 0, 0], [0.3, 0.38, 0.07], "#e2af72", palette, 0.85);
    ["#e47776", "#6fc6c3", "#ffd66e"].forEach((c, i) =>
      soft(
        [-0.08 + (i % 2) * 0.18, -0.2 + i * 0.18, 0.076],
        [0.067, 0.065, 0.018],
        c,
        palette,
        1,
        [0, 0, 0],
        true,
      ),
    );
    line(
      [
        [0.85, 0.56, 0.14],
        [0.81, 0.94, 0.13],
        [0.78, 1.29, 0.1],
      ],
      0.045,
      "#e2af72",
    );
    soft([0.78, 1.34, 0.1], [0.075, 0.16, 0.07], "#e47776");
  }
  if (space) {
    soft(
      [0, 2.08, -0.02],
      [0.87, 0.82, 0.74],
      a.outfit,
      root,
      0.8,
      [0, 0, 0],
      true,
    );
    soft(
      [0, 2.1, 0.555],
      [0.697, 0.585, 0.27],
      "#29485e",
      root,
      0.68,
      [0, 0, 0],
      true,
    );
    soft(
      [-0.23, 2.4, 0.789],
      [0.22, 0.075, 0.012],
      "#b0e9ee",
      root,
      0.85,
      [0, 0, -0.25],
    );
    soft(
      [0.28, 1.86, 0.787],
      [0.11, 0.024, 0.01],
      "#649eaf",
      root,
      0.9,
      [0, 0, -0.22],
    );
    for (const s of [-1, 1]) {
      soft([s * 0.84, 2.08, 0], [0.1, 0.25, 0.23], a.accent, root, 0.6);
      soft([s * 0.87, 2.08, 0.02], [0.055, 0.11, 0.12], cream, root, 0.8);
    }
    soft([0, 1.31, 0.04], [0.48, 0.115, 0.39], a.accent, root, 0.7);
    soft([0, 1.02, 0.35], [0.25, 0.22, 0.06], a.accent, root, 0.55);
    soft([0, 1.09, 0.417], [0.14, 0.045, 0.015], "#29485e", root, 0.6);
    for (const s of [-1, 1])
      soft([s * 0.09, 0.94, 0.42], [0.035, 0.035, 0.015], cream, root, 1);
    soft([0, 1.03, -0.39], [0.33, 0.43, 0.21], "#a7c7d5", root, 0.6);
    for (const s of [-1, 1])
      soft([s * 0.23, 0.99, -0.57], [0.12, 0.32, 0.14], a.accent);
    if (female) {
      line(
        [
          [0.61, 2.49, -0.13],
          [0.79, 2.77, -0.12],
          [0.85, 2.9, -0.08],
        ],
        0.035,
        a.accent,
      );
      soft([0.85, 2.92, -0.08], [0.09, 0.09, 0.09], "#f5c2d4");
    }
  }
  return root;
}
