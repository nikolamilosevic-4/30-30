import { CatmullRomCurve3, BufferGeometry, TubeGeometry, Vector3 } from "three";
import { barkSegment, combine, sculptLobe, tint } from "./kingdom-geometry";
import type { Point3 } from "./world-layout";

type Joint =
  | "body"
  | "head"
  | "tail"
  | "leftWing"
  | "rightWing"
  | "leftFore"
  | "rightFore"
  | "leftHind"
  | "rightHind";
type Part = { joint: Joint; pivot: Point3; geometry: BufferGeometry };
type Species = {
  family: "hoof" | "paw" | "bird" | "amphibian" | "fish" | "insect";
  coat: string;
  trim: string;
  dark: string;
  scale: number;
};

export const animals = {
  deer: {
    family: "hoof",
    coat: "#ac7146",
    trim: "#e6c399",
    dark: "#443024",
    scale: 1.04,
  },
  elk: {
    family: "hoof",
    coat: "#9b744d",
    trim: "#cfaa78",
    dark: "#484034",
    scale: 1.19,
  },
  fox: {
    family: "paw",
    coat: "#d16d36",
    trim: "#fff1cc",
    dark: "#44352f",
    scale: 0.8,
  },
  wolf: {
    family: "paw",
    coat: "#737d79",
    trim: "#d0d5c6",
    dark: "#484b45",
    scale: 1.02,
  },
  bear: {
    family: "paw",
    coat: "#735444",
    trim: "#b28a63",
    dark: "#3d302a",
    scale: 1.25,
  },
  rabbit: {
    family: "paw",
    coat: "#a99b84",
    trim: "#e9dbbd",
    dark: "#705f52",
    scale: 0.54,
  },
  squirrel: {
    family: "paw",
    coat: "#b76542",
    trim: "#ebc68c",
    dark: "#75402e",
    scale: 0.48,
  },
  monkey: {
    family: "paw",
    coat: "#9c6e49",
    trim: "#dfad83",
    dark: "#4e372b",
    scale: 0.73,
  },
  eagle: {
    family: "bird",
    coat: "#725138",
    trim: "#efe7ce",
    dark: "#3a3129",
    scale: 1.28,
  },
  owl: {
    family: "bird",
    coat: "#94785a",
    trim: "#e3c9a1",
    dark: "#584438",
    scale: 0.91,
  },
  parrot: {
    family: "bird",
    coat: "#ce5244",
    trim: "#f7bd4d",
    dark: "#386dab",
    scale: 0.92,
  },
  duck: {
    family: "bird",
    coat: "#7f837a",
    trim: "#ecd7b9",
    dark: "#2b7560",
    scale: 0.71,
  },
  finch: {
    family: "bird",
    coat: "#8e7254",
    trim: "#e59257",
    dark: "#5c5143",
    scale: 0.45,
  },
  frog: {
    family: "amphibian",
    coat: "#76a648",
    trim: "#d7d37c",
    dark: "#496f38",
    scale: 0.62,
  },
  turtle: {
    family: "amphibian",
    coat: "#6d8d47",
    trim: "#b6a45e",
    dark: "#544f35",
    scale: 0.72,
  },
  lizard: {
    family: "amphibian",
    coat: "#74a870",
    trim: "#d9c774",
    dark: "#3c705b",
    scale: 0.7,
  },
  fish: {
    family: "fish",
    coat: "#d6864f",
    trim: "#f0d7a4",
    dark: "#8a5949",
    scale: 0.75,
  },
  butterfly: {
    family: "insect",
    coat: "#eaa146",
    trim: "#fff0ae",
    dark: "#483a36",
    scale: 0.46,
  },
  bee: {
    family: "insect",
    coat: "#efb946",
    trim: "#d9eee8",
    dark: "#503731",
    scale: 0.35,
  },
  dragonfly: {
    family: "insect",
    coat: "#5aa994",
    trim: "#a6ded4",
    dark: "#405e61",
    scale: 0.47,
  },
} satisfies Record<string, Species>;
export type Animal = keyof typeof animals;

const eye = "#25211e";
const eyeLight = "#f4e0bb";
const cheek = "#d69780";
const cache = new Map<Animal, { parts: Part[]; lod: BufferGeometry }>();

function sculpt() {
  const parts: { joint: Joint; pivot: Point3; shapes: BufferGeometry[] }[] = [];
  function part(joint: Joint = "body", pivot: Point3 = [0, 0, 0]) {
    const shapes: BufferGeometry[] = [];
    parts.push({ joint, pivot, shapes });
    const lobe = (
      color: string,
      p: Point3,
      size: Point3,
      tip = 0,
      roll = 0,
      detail = 14,
    ) => {
      const taper = tip
        ? (v: Vector3) => {
            const ratio = 1 - tip * Math.max(0, v.z);
            v.x *= ratio;
            v.y *= ratio;
          }
        : undefined;
      shapes.push(
        tint(
          sculptLobe(p, size, detail, taper, roll),
          color,
          (x, y, z) =>
            0.87 +
            Math.max(0, Math.min(0.25, y * 0.11 + 0.09)) +
            Math.sin(x * 13 + y * 8 + z * 7) * 0.028,
        ),
      );
    };
    const link = (
      color: string,
      a: Point3,
      b: Point3,
      base: number,
      tip: number,
    ) => shapes.push(tint(barkSegment(a, b, base, tip, 8), color));
    const curve = (color: string, points: Point3[], width: number) =>
      shapes.push(
        tint(
          new TubeGeometry(
            new CatmullRomCurve3(points.map((p) => new Vector3(...p))),
            14,
            width,
            7,
          ),
          color,
        ),
      );
    const visibleEyes = (
      spread: number,
      y: number,
      z: number,
      radius: number,
    ) => {
      for (const side of [-1, 1]) {
        lobe(
          eye,
          [side * spread, y, z],
          [radius * 0.94, radius, radius * 0.55],
          0,
          side * 0.14,
          10,
        );
        lobe(
          eyeLight,
          [side * spread - radius * 0.18, y + radius * 0.29, z + radius * 0.44],
          [radius * 0.26, radius * 0.23, radius * 0.17],
          0,
          0,
          7,
        );
      }
    };
    return { lobe, link, curve, visibleEyes };
  }
  return {
    part,
    finish() {
      const result = parts
        .filter((p) => p.shapes.length)
        .map(({ joint, pivot, shapes }) => ({
          joint,
          pivot,
          geometry: combine(shapes),
        }));
      const lod = combine(
        result.map(({ pivot, geometry }) =>
          geometry.clone().translate(...pivot),
        ),
      );
      return { parts: result, lod };
    },
  };
}
type Model = ReturnType<typeof sculpt>;

function quadruped(model: Model, name: Animal, spec: Species) {
  const { coat, trim, dark } = spec;
  const hoof = spec.family === "hoof";
  const bear = name === "bear";
  const rabbit = name === "rabbit";
  const squirrel = name === "squirrel";
  const monkey = name === "monkey";
  const compact = rabbit || squirrel || monkey;
  const fox = name === "fox";
  const y = hoof ? 1.82 : bear ? 1.34 : compact ? 0.86 : 1.24;
  const width = hoof ? 0.45 : bear ? 0.75 : compact ? 0.49 : 0.43;
  const length = hoof ? 1.08 : bear ? 1.2 : compact ? 0.77 : 1.02;
  const headY = y + (hoof ? 0.9 : compact ? 0.48 : 0.45);
  const headZ = length * 0.82;
  const body = model.part();
  body.lobe(coat, [0, y, -0.12], [width, width * 1.12, length]);
  body.lobe(
    coat,
    [0, y - 0.06, -length * 0.53],
    [width * 0.99, width * 1.11, length * 0.54],
  );
  body.lobe(
    trim,
    [0, y - width * 0.53, 0.05],
    [width * 0.83, width * 0.54, length * 0.66],
  );
  body.lobe(
    hoof && name === "elk" ? dark : coat,
    [0, y + 0.1, length * 0.52],
    [width * 0.85, hoof ? 0.76 : 0.45, 0.54],
    -0.15,
  );
  if (name === "deer") {
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++)
        body.lobe(
          "#d6aa73",
          [
            side * (width * 0.91 + 0.045 * Math.sin(i)),
            y + 0.22 + (i % 2) * 0.12,
            -0.77 + i * 0.203,
          ],
          [0.048, 0.057, 0.059],
          0,
          0,
          6,
        );
  }
  const head = model.part("head", [0, headY, headZ]);
  const skull = hoof ? 0.36 : bear ? 0.52 : compact ? 0.38 : 0.37;
  head.lobe(coat, [0, 0.1, 0.05], [skull, skull * 0.93, skull * 1.02], 0.1);
  head.lobe(
    trim,
    [0, -0.1, 0.31],
    [skull * 0.73, skull * 0.57, fox || hoof || name === "wolf" ? 0.43 : 0.23],
    0.29,
  );
  head.lobe(
    dark,
    [0, -0.047, fox || hoof || name === "wolf" ? 0.673 : 0.52],
    [skull * 0.37, skull * 0.23, 0.102],
  );
  const earHeight = rabbit ? 0.67 : hoof || fox || name === "wolf" ? 0.33 : 0.2;
  const earWidth = rabbit ? 0.133 : 0.161;
  for (const side of [-1, 1]) {
    head.lobe(
      coat,
      [side * skull * 0.72, 0.29 + earHeight * 0.42, -0.055],
      [earWidth, earHeight, 0.105],
      0,
      -side * (rabbit ? 0.19 : 0.38),
    );
    head.lobe(
      rabbit ? cheek : trim,
      [side * skull * 0.76, 0.31 + earHeight * 0.41, 0.016],
      [earWidth * 0.65, earHeight * 0.72, 0.052],
      0,
      -side * 0.34,
      10,
    );
    if (fox || name === "wolf") {
      head.lobe(
        trim,
        [side * 0.263, -0.027, 0.11],
        [0.19, 0.145, 0.232],
        0.57,
        0.17 * side,
      );
    }
    if (hoof && (name === "elk" || name === "deer")) {
      const h = name === "elk" ? 0.84 : 0.57;
      head.curve(
        trim,
        [
          [side * 0.208, 0.39, -0.13],
          [side * 0.34, 0.58, -0.29],
          [side * 0.56, 0.63 + h * 0.38, -0.4],
          [side * 0.61, 0.63 + h * 0.62, -0.49],
        ],
        0.044,
      );
      head.link(
        trim,
        [side * 0.37, 0.64, -0.32],
        [side * 0.33, 0.71 + h * 0.52, -0.24],
        0.042,
        0.014,
      );
      head.link(
        trim,
        [side * 0.56, 0.65 + h * 0.33, -0.39],
        [side * 0.71, 0.76 + h * 0.44, -0.29],
        0.033,
        0.012,
      );
    }
  }
  if (monkey) head.lobe(trim, [0, 0.115, 0.31], [0.277, 0.271, 0.095]);
  head.visibleEyes(
    skull * 0.61,
    0.17,
    skull * 0.81 + 0.024,
    compact || bear ? 0.084 : 0.063,
  );
  const legs: [Joint, number, number][] = [
    ["leftFore", -1, 1],
    ["rightFore", 1, 1],
    ["leftHind", -1, -1],
    ["rightHind", 1, -1],
  ];
  for (const [joint, side, front] of legs) {
    const h = hoof ? 1.46 : bear ? 1.03 : compact ? 0.47 : 0.95;
    const foot = bear ? 0.22 : hoof ? 0.103 : compact ? 0.13 : 0.112;
    const upper = foot * (bear || rabbit || monkey ? 1.45 : 1.25);
    const leg = model.part(joint, [
      side * width * 0.7,
      h,
      length * 0.61 * front - 0.09,
    ]);
    leg.lobe(
      coat,
      [0, -h * 0.24, -0.035],
      [upper, h * 0.42, upper * 1.18],
      0,
      0.035 * side,
    );
    leg.link(
      hoof ? coat : dark,
      [0, -h * 0.26, -0.085],
      [0, -h + foot * 0.75, 0.052],
      foot * 0.85,
      foot * 0.67,
    );
    leg.lobe(
      hoof ? dark : coat,
      [0, -h + foot * 0.54, 0.12],
      [foot, foot * 0.62, foot * 1.52],
      0.13,
    );
  }
  const tail = model.part("tail", [0, y + 0.11, -length * 0.85]);
  if (squirrel || monkey) {
    tail.curve(
      dark,
      [
        [0, 0, 0],
        [0.05, 0.32, -0.51],
        [0.18, 0.94, -0.88],
        [0.17, 1.29, -0.74],
        [0.12, 1.19, -0.46],
      ],
      squirrel ? 0.18 : 0.082,
    );
    if (squirrel) {
      tail.lobe(coat, [0.15, 0.81, -0.8], [0.33, 0.77, 0.35], 0.12, -0.16);
      tail.lobe(trim, [0.11, 1.31, -0.65], [0.25, 0.27, 0.33]);
    }
  } else if (fox || name === "wolf") {
    tail.lobe(
      coat,
      [0, -0.2, -0.55],
      [fox ? 0.27 : 0.19, 0.23, 0.78],
      -0.42,
      0.07,
    );
    tail.lobe(
      fox ? trim : dark,
      [0, -0.24, -1.11],
      [0.175, 0.155, 0.27],
      -0.25,
    );
  } else {
    tail.lobe(
      hoof ? coat : trim,
      [0, 0.03, -0.17],
      [hoof ? 0.13 : 0.19, 0.15, 0.28],
      -0.3,
    );
  }
}

function bird(model: Model, name: Animal, spec: Species) {
  const { coat, trim, dark } = spec;
  const owl = name === "owl";
  const duck = name === "duck";
  const eagle = name === "eagle";
  const parrot = name === "parrot";
  const headY = duck ? 0.77 : owl ? 1.0 : 0.83;
  const body = model.part();
  body.lobe(
    coat,
    [0, 0.47, -0.11],
    [owl ? 0.42 : 0.37, owl ? 0.53 : 0.35, duck ? 0.71 : 0.58],
    0.07,
  );
  body.lobe(trim, [0, 0.41, 0.19], [0.31, 0.3, duck ? 0.41 : 0.3]);
  const tail = model.part("tail", [0, 0.44, -0.47]);
  for (let i = -2; i <= 2; i++)
    tail.lobe(
      dark,
      [i * 0.079, -0.014, -0.34],
      [0.093, 0.041, parrot ? 0.63 : 0.42],
      0,
      0,
      9,
    );
  const head = model.part("head", [0, headY, duck ? 0.38 : 0.23]);
  head.lobe(
    duck ? dark : eagle ? trim : coat,
    [0, 0.074, 0],
    [owl ? 0.43 : 0.29, owl ? 0.35 : 0.27, 0.31],
    0.07,
  );
  if (owl || parrot)
    for (const side of [-1, 1]) {
      head.lobe(
        trim,
        [side * 0.185, 0.07, 0.235],
        [owl ? 0.208 : 0.15, owl ? 0.224 : 0.131, 0.102],
        0,
        side * 0.18,
      );
      if (owl)
        head.lobe(
          dark,
          [side * 0.31, 0.31, -0.02],
          [0.113, 0.205, 0.132],
          0.23,
          -side * 0.46,
        );
    }
  if (duck) head.lobe("#fff3da", [0, -0.22, -0.02], [0.251, 0.07, 0.229]);
  head.lobe(
    duck ? "#dfa048" : "#c89a5c",
    [0, duck ? -0.018 : 0.006, 0.325],
    [duck ? 0.164 : 0.107, duck ? 0.059 : 0.094, duck ? 0.248 : 0.171],
    0.66,
  );
  if (eagle || parrot)
    head.lobe("#8d7048", [0, -0.071, 0.427], [0.083, 0.125, 0.104], 0.3);
  head.visibleEyes(
    owl ? 0.18 : 0.179,
    0.138,
    owl ? 0.322 : 0.208,
    owl ? 0.097 : 0.048,
  );
  for (const side of [-1, 1]) {
    const wing = model.part(side === -1 ? "leftWing" : "rightWing", [
      side * 0.23,
      0.54,
      0.02,
    ]);
    const span = eagle ? 1.7 : owl ? 1.17 : parrot ? 1.05 : 0.86;
    wing.lobe(
      coat,
      [side * span * 0.37, 0, -0.05],
      [span * 0.55, 0.108, 0.326],
      0.11,
    );
    for (let i = 0; i < 8; i++) {
      const u = (i + 1) / 8;
      const edge = Math.sin(u * 2.85);
      const feather = parrot && i > 2 ? dark : i >= 5 ? dark : coat;
      wing.lobe(
        feather,
        [side * span * (u * 0.97 + 0.08), -0.012, -0.17 - edge * 0.3],
        [span * 0.15, 0.041, 0.16 + edge * 0.35],
        0.22,
        -side * 0.08,
        9,
      );
    }
    if (duck) {
      const leg = model.part(side === -1 ? "leftFore" : "rightFore", [
        side * 0.17,
        0.24,
        -0.18,
      ]);
      leg.link("#c9894a", [0, 0, 0], [0, -0.16, 0.035], 0.048, 0.043);
      leg.lobe("#dfa048", [0, -0.205, 0.14], [0.117, 0.045, 0.171], 0.14);
    }
  }
}

function smallAnimal(
  model: Model,
  name: Animal,
  { coat, trim, dark }: Species,
) {
  const body = model.part();
  if (name === "fish") {
    body.lobe(coat, [0, 0.02, 0], [0.166, 0.31, 0.77], 0.16);
    body.lobe(trim, [0, -0.136, 0.02], [0.16, 0.15, 0.61], 0.27);
    body.lobe(dark, [0, 0.38, -0.14], [0.051, 0.19, 0.29], 0, 0, 9);
    body.visibleEyes(0.142, 0.115, 0.48, 0.056);
    const tail = model.part("tail", [0, 0.01, -0.54]);
    tail.lobe(dark, [0, 0.11, -0.23], [0.047, 0.134, 0.31], -0.28);
    tail.lobe(coat, [0, -0.12, -0.27], [0.044, 0.141, 0.305], -0.3);
    return;
  }
  if (animals[name].family === "insect") {
    const butterfly = name === "butterfly";
    const dragonfly = name === "dragonfly";
    body.lobe(
      dark,
      [0, 0.035, -0.03],
      [dragonfly ? 0.067 : 0.14, 0.12, dragonfly ? 0.78 : 0.44],
      0.15,
    );
    if (!butterfly) {
      for (let i = 0; i < (dragonfly ? 6 : 3); i++) {
        body.lobe(
          coat,
          [0, 0.063, -0.26 + i * (dragonfly ? 0.19 : 0.147)],
          [dragonfly ? 0.064 : 0.143, 0.103, 0.052],
        );
      }
    }
    body.lobe(dark, [0, 0.077, 0.38], [0.135, 0.111, 0.14]);
    for (const side of [-1, 1]) {
      body.curve(
        dark,
        [
          [side * 0.071, 0.1, 0.4],
          [side * 0.17, 0.22, 0.53],
          [side * 0.22, 0.31, 0.64],
        ],
        0.018,
      );
      const wing = model.part(side === -1 ? "leftWing" : "rightWing", [
        side * 0.083,
        0.1,
        0.1,
      ]);
      const sweep = butterfly ? 0.45 : dragonfly ? 0.56 : 0.33;
      wing.lobe(
        butterfly ? dark : trim,
        [side * sweep, 0, 0.15],
        [sweep * 1.13, 0.045, butterfly ? 0.43 : 0.154],
        0.12,
        side * 0.08,
      );
      wing.lobe(
        butterfly ? dark : trim,
        [side * sweep * 0.82, -0.011, -0.23],
        [sweep * 0.92, 0.04, butterfly ? 0.34 : 0.13],
      );
      if (butterfly) {
        wing.lobe(
          coat,
          [side * 0.45, 0.045, 0.155],
          [0.422, 0.023, 0.34],
          0.16,
        );
        wing.lobe(
          coat,
          [side * 0.348, 0.035, -0.205],
          [0.323, 0.021, 0.251],
          -0.17,
        );
        for (let i = 0; i < 4; i++)
          wing.lobe(
            trim,
            [side * (0.57 + i * 0.087), 0.053, 0.425 - i * 0.132],
            [0.041, 0.012, 0.04],
            0,
            0,
            7,
          );
      }
    }
    return;
  }
  const turtle = name === "turtle";
  const frog = name === "frog";
  body.lobe(
    coat,
    [0, 0.36, -0.04],
    [
      turtle ? 0.52 : 0.39,
      frog ? 0.32 : 0.26,
      turtle ? 0.77 : frog ? 0.52 : 0.8,
    ],
    0.1,
  );
  if (turtle) {
    body.lobe(dark, [0, 0.49, -0.09], [0.59, 0.48, 0.78], 0.12);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      body.lobe(
        trim,
        [Math.cos(a) * 0.372, 0.755, Math.sin(a) * 0.52 - 0.09],
        [0.165, 0.16, 0.179],
        0.13,
        -Math.cos(a) * 0.59,
        9,
      );
    }
    body.lobe("#91834b", [0, 0.84, -0.08], [0.25, 0.15, 0.266]);
  } else {
    for (let i = 0; i < (frog ? 3 : 6); i++)
      body.lobe(
        dark,
        [0, frog ? 0.65 : 0.585, -0.51 + i * 0.16],
        [0.14, 0.045, 0.11],
        0,
        0,
        9,
      );
  }
  const head = model.part("head", [
    0,
    frog ? 0.45 : 0.325,
    turtle ? 0.63 : 0.47,
  ]);
  head.lobe(coat, [0, 0.05, 0.135], [frog ? 0.31 : 0.236, 0.206, 0.343], 0.37);
  head.lobe(
    trim,
    [0, -0.048, 0.25],
    [frog ? 0.246 : 0.177, 0.105, 0.229],
    0.25,
  );
  if (frog)
    for (const s of [-1, 1])
      head.lobe(coat, [s * 0.219, 0.213, 0.19], [0.134, 0.134, 0.145]);
  head.visibleEyes(
    frog ? 0.223 : 0.141,
    frog ? 0.231 : 0.126,
    frog ? 0.306 : 0.35,
    frog ? 0.087 : 0.05,
  );
  for (const s of [-1, 1])
    for (const hind of [false, true]) {
      const leg = model.part(
        hind
          ? s < 0
            ? "leftHind"
            : "rightHind"
          : s < 0
            ? "leftFore"
            : "rightFore",
        [s * 0.32, 0.26, hind ? -0.35 : 0.33],
      );
      leg.lobe(
        coat,
        [s * 0.092, -0.001, hind ? -0.063 : 0.018],
        [0.213, hind && frog ? 0.207 : 0.113, 0.195],
        0.2,
      );
      leg.lobe(
        dark,
        [s * 0.188, -0.13, 0.083],
        [0.127, 0.066, frog ? 0.23 : 0.152],
        0.2,
      );
      if (frog)
        for (let i = -1; i <= 1; i++)
          leg.lobe(
            trim,
            [s * 0.19 + i * 0.075, -0.172, 0.29],
            [0.029, 0.028, 0.084],
            0,
            0,
            6,
          );
    }
  if (!frog) {
    const tail = model.part("tail", [0, 0.29, -0.66]);
    tail.curve(
      coat,
      [
        [0, 0.03, 0],
        [0.045, 0.01, -0.23],
        [0.204, -0.03, -0.51],
        [0.267, -0.04, turtle ? -0.57 : -0.85],
      ],
      turtle ? 0.075 : 0.105,
    );
  }
}

export function animalModel(name: Animal) {
  const prior = cache.get(name);
  if (prior) return prior;
  const model = sculpt();
  const spec = animals[name];
  if (spec.family === "hoof" || spec.family === "paw")
    quadruped(model, name, spec);
  else if (spec.family === "bird") bird(model, name, spec);
  else smallAnimal(model, name, spec);
  const result = model.finish();
  cache.set(name, result);
  return result;
}
