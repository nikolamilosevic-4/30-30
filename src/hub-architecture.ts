import { TorusGeometry } from "three";
import { artFor } from "./art-direction";
import { campusArtOrder, campusDistrict } from "./campus-design";
import { Scenery } from "./scenery-geometry";

// A single reading hall kit for every mapped lecture. The roof is an open
// book in silhouette. Local materials and ornament vary, the footprint,
// beacon, front desk, sign and through court always occupy the same space.
const orbit = new TorusGeometry(1, 0.047, 6, 40);
const arch = new TorusGeometry(1, 0.125, 7, 24, Math.PI);
const gold = "#e9b65d",
  glass = "#134350",
  pages = "#ffe6aa";
export function hubArchitecture(order: number, district: number) {
  const b = new Scenery(),
    lights = new Scenery();
  const art = artFor(order);
  const campus = order === campusArtOrder;
  const facade = campus ? campusDistrict(district).facade : art.stone;
  const cover = order === 7 ? "#354663" : campus ? "#275b66" : art.roof;
  const accent =
    order === 2
      ? "#ffd595"
      : order === 1
        ? "#53ffa7"
        : order === 7
          ? "#97edff"
          : "#ffdc8c";
  const organic = order === 2;
  b.cylinder(cover, [0, -1.47, 0], 17.7, 1.94, 0.97);
  b.cylinder(gold, [0, -0.55, 0], 17.49, 0.22);
  b.cylinder(facade, [0, -0.21, 0], 17.37, 0.64);
  b.cylinder(cover, [0, 0.12, 12], 2.96, 0.07);
  // Landing, reading room and recessed entry, away from the travel lane.
  for (let i = 0; i < 4; i++)
    b.box(
      i === 3 ? cover : facade,
      [0, 0.21 + i * 0.24, 1.24 - i * 0.64],
      [18.6 - i * 0.6, 0.29, 14.4],
    );
  b.cylinder(facade, [0, 5.63, -1], 6.42, 9.5, 0.95);
  b.cylinder(cover, [0, 10.43, -1], 6.61, 0.71);
  b.cylinder(gold, [0, 10.87, -1], 6.55, 0.18);
  b.ball(cover, [0, 10.61, -1], [6.26, 3.8, 6.26]);
  b.box(glass, [0, 3.25, 5.05], [4.3, 4.8, 1.1]);
  b.add(arch, gold, [0, 4.94, 5.64], [2.25, 2.25, 2.2]);
  b.ball(glass, [0, 4.85, 5.4], [2.1, 2.08, 0.19]);
  for (const s of [-1, 1]) {
    b.box(gold, [s * 2.23, 2.91, 5.63], [0.42, 4.19, 0.44]);
    lights.box(accent, [s * 0.25, 3, 5.64], [0.093, 3.85, 0.13]);
    for (let i = 0; i < 3; i++) {
      const x = s * (4 + i * 2.16);
      b.box(cover, [x, 4.37, 3.6], [2.15, 7.14, 1.53]);
      b.box(glass, [x, 4.36, 4.4], [1.68, 6.47, 0.26]);
      lights.box(accent, [x, 4.53, 4.61], [0.31, 5.42, 0.09]);
      b.box(facade, [x, 4.54, -1], [2.31, 7.27, 8.1]);
      if (organic) {
        b.ball(facade, [x + 0.91 * s, 4.72, 4.73], [0.66, 4.59, 0.78]);
        b.ball(cover, [x, 7.81, -0.2], [1.66, 2.89, 4.75]);
      } else {
        const col = x + 0.92 * s;
        b.cylinder(facade, [col, 4.32, 4.85], 0.42, 7.32, 0.81);
        b.box(gold, [col, 7.64, 4.85], [1, 0.39, 1]);
        b.box(facade, [col, 1.03, 4.85], [1.13, 0.53, 1.13]);
      }
    }
    // Curved page stacks under the weatherproof covers.
    for (let i = 0; i < 4; i++) {
      const x = s * (1.55 + i * 2.54),
        h = 8.4 + i * 0.35 + Math.sin(i * 0.72) * 0.67;
      const tilt = (0.34 - 0.066 * i) * s;
      b.box(cover, [x, h, 0], [2.9, 0.55, 12], 0, tilt);
      for (let j = 0; j < 3; j++)
        b.box(
          j === 1 ? gold : pages,
          [x, h + 0.43 + j * 0.22, 0],
          [2.82, 0.21, 11.44],
          0,
          tilt + j * s * 0.027,
        );
      b.box(cover, [x, h + 1.3, 0], [2.91, 0.37, 12.12], 0, tilt + 0.083 * s);
      b.box(gold, [x, h + 1.27, 6.09], [2.92, 0.17, 0.1], 0, tilt + 0.083 * s);
    }
    // Short, paired sign brackets seated in the dome.
    b.box(cover, [s * 3.45, 15.47, 0], [0.48, 5.16, 0.6]);
    b.box(gold, [s * 3.45, 13.95, 0], [0.76, 0.24, 0.86]);
    b.box(gold, [s * 3.45, 16.65, 0], [0.7, 0.32, 0.79]);
    if (organic) {
      const x = s * 10;
      b.strand(
        [
          [x, 0.25, -2],
          [x + s, 4, -2],
          [x + s * 1.6, 7, -2],
          [x, 10, -2],
          [x - s, 13, -2],
        ],
        1.07,
        0.23,
        cover,
        facade,
      );
      b.strand(
        [
          [x + s * 1.6, 7, -2],
          [x + s * 2.6, 9, -2],
          [x + s * 2.7, 11, -2],
        ],
        0.67,
        0.17,
        cover,
        facade,
      );
      lights.ball(accent, [x - s, 13, -2], 0.63);
      lights.ball(accent, [x + s * 2.7, 11, -2], 0.44);
    } else if (order === 3) {
      b.cylinder(facade, [s * 10.54, 5.58, -0.8], 1.16, 11, 0.68);
      b.cylinder(gold, [s * 10.54, 11.48, -0.8], 1.09, 0.75);
      b.cylinder(facade, [s * 10.54, 12.8, -0.8], 1, 2, 0.02);
    } else if (order === 4 || order === 6) {
      const x = s * 9.41;
      b.box(
        order === 4 ? "#84412f" : "#744f38",
        [x, 5.26, -3],
        [3.32, 10.42, 4.27],
      );
      b.cylinder(
        order === 4 ? "#edf3fc" : "#be7546",
        [x, 12.42, -3],
        3.02,
        4.2,
        0.06,
      );
      lights.box(accent, [x, 8.6, -0.84], [1.21, 1.39, 0.2]);
    } else if (order === 5 || order === 9) {
      for (let i = 0; i < 4; i++)
        b.box(
          i % 2 ? cover : facade,
          [s * (10.42 - i * 0.42), 1.31 + i * 2.08, -1],
          [2.9, 2.14, 7.45],
        );
      for (let i = 0; i < 7; i++)
        b.box(
          gold,
          [s * 10.5, 2 + i * 0.64, 2.8],
          [i % 2 ? 0.87 : 1.75, 0.15, 0.1],
        );
    } else {
      b.box(cover, [s * 9.9, 6.12, -0.9], [2.35, 12.32, 6.35]);
      for (let i = 0; i < 8; i++)
        lights.box(
          accent,
          [s * 9.9, 3.69 + i * 0.99, 2.34],
          [1.76, 0.17, 0.12],
        );
    }
  }
  // Orbital lens set into the spine, directly under the illuminated sign.
  b.cylinder(cover, [0, 10.07, 5.02], 2.23, 1.1);
  b.add(orbit, gold, [0, 12.45, 5.2], [2.3, 2.3, 2.3]);
  b.add(orbit, gold, [0, 12.45, 5.2], [2.28, 2.28, 2.28], [0.95, 0.36, 0.15]);
  lights.ball(accent, [0, 12.45, 5.2], 0.87);
  return { stone: b.finish(), light: lights.finish(), accent };
}
