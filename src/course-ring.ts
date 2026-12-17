import type { Point3 } from "./world-layout";

// Start at the lowest elevation already available in the menu's OrbitControls.
// Extra orthographic distance keeps the nearest island in front of the camera
// even on a tall phone, without changing its apparent size.
const tilt = Math.PI / 2 - 1.16;
export const courseRingCamera: Point3 = [0, Math.sin(tilt) * 1200, Math.cos(tilt) * 1200];
// Frame the visible island centres, above the waterline, at the lower elevation.
export const courseRingFocusY = 8;

type Seat = { x: number; y: number; width: number };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function usesCoursePreview(width: number, height: number, coarsePointer: boolean) {
  return width <= 700 || (width <= 1024 && (height < 560 || coarsePointer));
}

export const phoneTilt = Math.PI / 10;

// Fit the entire swept silhouette, not just the initial seats. At 18 degrees
// the widest coast reaches 20.05, the peak 28.39 and the lower rim 17.37
// from the focus plane. These bounds also contain the selection torus.
export function phoneOrbit(count: number, width: number, top: number, bottom: number,
  meterWidth: number, meterHeight: number) {
  const space = bottom - top;
  const middle = (top + bottom) / 2;
  if (count === 1) {
    const zoom = Math.min(width / 61, (space - meterHeight - 18) / 47);
    const center = middle + (meterHeight + 18 + 11 * zoom) / 2;
    return { zoom, center, meter: center - 29 * zoom - 18 - meterHeight / 2, rx: 0, ry: 0 };
  }
  const chord = 2 * Math.sin(Math.PI / count);
  const radius = (zoom: number) => {
    const rx = Math.min(width / 2 - 20.25 * zoom, Math.max(space * 1.5, meterWidth * 0.96));
    const ry = Math.min((space - 47 * zoom) / 2, rx * (1.24 + 0.045 * count));
    return { rx, ry };
  };
  // Neighbour displacements trace a second ellipse scaled by the chord.
  // Keep the corners of both exclusion rectangles inside their ellipses.
  let low = 0, high = Math.min(width / 41, space / 47);
  for (let i = 0; i < 16; i++) {
    const z = (low + high) / 2;
    const { rx, ry } = radius(z);
    if (Math.hypot((meterWidth / 2 + 5 + 20.25 * z) / rx,
        (meterHeight / 2 + 5 + 23.5 * z) / ry) < 1 &&
        Math.hypot((40.5 * z + 5) / rx, (47 * z + 5) / ry) < chord) low = z;
    else high = z;
  }
  const { rx, ry } = radius(low);
  const center = middle + 5.5 * low;
  return { zoom: low, center, meter: middle, rx, ry };
}

export function phoneSeat(orbit: ReturnType<typeof phoneOrbit>, angle: number): Point3 {
  return [orbit.rx * Math.sin(angle) / orbit.zoom, 0,
    -orbit.ry * Math.cos(angle) / (orbit.zoom * Math.sin(phoneTilt))];
}

// Plan in projected pixels. Only the island centres are converted to world
// coordinates. Captions keep a readable type size independently of camera zoom.
export function courseRing(count: number, width: number, height: number) {
  const halfW = width / 2,
    halfH = height / 2;
  const short = height < 560 && width >= 540,
    phone = width <= 700;
  const chrome = short ? 47 : phone ? 58 : 72;
  const middle = short ? 30 : phone ? 49 : 64;
  const room = Math.max(42, halfH - chrome - middle);
  const stack = (!short && width < 600) || (width < 1024 && height > width * 1.14);
  const rows = !stack && (height < 650 || width < 1010 || width / count < 99);
  const seats: Seat[] = [];
  const captionWidth = clamp(width * 0.112, 124, 138);
  let zoom: number;
  if (count === 1) {
    zoom = Math.min(4.5, width / 66, height / 170);
    seats.push({ x: 0, y: 0, width: captionWidth });
  } else if (stack) {
    // One cap at the top and (for even counts) one at the bottom. The
    // other pairs follow the two shores clockwise around the centre band.
    const pairs = Math.floor((count - 1) / 2);
    const upper = count % 2 ? Math.floor(pairs / 2) : Math.ceil(pairs / 2);
    const lower = pairs - upper;
    const slot = room / Math.max(1, upper + 1, lower + Number(count % 2 === 0));
    const label = clamp(width * 0.27, 99, 154);
    const capWidth = Math.min(168, width * 0.53);
    zoom = Math.max(0.85, Math.min(4.6, slot / 43, (halfW - label - 23) / 38));
    const edge = halfW - Math.max(width * 0.09, 19 * zoom + 8);
    const capOffset = capWidth / 2 - 14;
    for (let i = 0; i < count; i++) {
      const n = Math.min(i, count - i),
        left = i > count / 2;
      if (!n || n > pairs) {
        const sign = n ? 1 : -1;
        seats.push({
          x: sign * capOffset,
          y: sign * (halfH - chrome - slot / 2),

          width: Math.min(capWidth, captionWidth),
        });
        continue;
      }
      const top = n <= upper;
      const pitch = room / (top ? upper + 1 : lower + Number(count % 2 === 0));
      const y = top ? -middle - (upper - n + 0.5) * pitch : middle + (n - upper - 0.5) * pitch;
      const inward = Math.max(0, edge - 19 * zoom - label - 16);
      const x = edge - Math.min(width * 0.08, inward) * Math.pow(Math.abs(y) / room, 2);
      seats.push({ x: left ? -x : x, y, width: Math.min(label, captionWidth) });
    }
  } else if (rows) {
    // Shallow viewports have room for two broad arcs. In landscape on
    // phones a side-by-side pairing uses the available width instead.
    const topCount = Math.ceil(count / 2);
    const cell = (width - 22) / topCount;
    const horizontal = room < 138;
    const label = horizontal ? Math.min(cell * 0.67, 151) : Math.min(154, cell - 10);
    const bow = horizontal ? 0 : Math.min(35, room * 0.09);
    zoom = Math.max(
      0.65,
      Math.min(
        5.2,
        horizontal
          ? Math.min((cell - label - (phone ? 11 : 16)) / 40, room / 43)
          : Math.min((cell - 12) / 40, (room - 66 - bow) / 42),
      ),
    );
    for (let i = 0; i < count; i++) {
      const index = (i + Math.floor(topCount / 2)) % count;
      const top = index < topCount;
      const columns = top ? topCount : count - topCount;
      const j = top ? index : count - 1 - index;
      const t = ((j + 0.5) / columns) * 2 - 1;
      const x = t * (halfW - 11) - (horizontal ? (label - 3) / 2 : 0);
      const y = horizontal ? middle + room / 2 : halfH - chrome - zoom * 21 - bow * t * t;
      seats.push({
        x,
        y: top ? -y : y,

        width: Math.min(label, clamp(cell - 40 * zoom - 6, 116, captionWidth)),
      });
    }
  } else {
    // Use the full independent axes of a wide ellipse, without constraining
    // the horizontal reach by the shorter vertical axis.
    zoom = Math.min(5.8, (height - 135) / 174, width / 301);
    const angles = Array.from({ length: count }, (_, i) =>
      count === 2 ? Math.PI * (i + 0.5) : (i * 2 * Math.PI) / count,
    );
    const reach = Math.max(...angles.map((a) => Math.abs(Math.sin(a))));
    const rx = (halfW - zoom * 20 - width * 0.026) / reach;
    const ry = halfH - chrome - 4 - zoom * 19;
    for (const a of angles) {
      // Separate neighbours at the sides of the ellipse where a tall
      // peak would otherwise reach the shore of the next island.
      const x = Math.sin(a) * rx,
        y = -Math.cos(a) * ry * (1 + 0.29 * Math.sin(a) ** 6);

      seats.push({ x, y, width: captionWidth });
    }
  }
  if (count > 0 && count < 10) {
    // Work in the same projected pixels as the captions. Tighten the ring and
    // use the space released by missing neighbours to show more island detail.
    const sparse = Math.min(1, (10 - count) / 5);
    if (count === 1) {
      // The single-course meter sits above the island.
      zoom = Math.min(width / 61, (Math.min(height * 0.22, 166) - 34) / 24);
    } else if (stack) {
      const pairs = Math.floor((count - 1) / 2);
      const upper = count % 2 ? Math.floor(pairs / 2) : Math.ceil(pairs / 2);
      const span = (halfH - chrome) * (1 - 0.18 * sparse);
      const gap = phone ? 36 : 42;
      const pitch = (span - gap) / Math.max(upper + 1, pairs - upper + Number(count % 2 === 0));
      zoom = Math.min(pitch / 43, width / (count === 2 ? 72 : 113 + 4 * count), 6.5);
      const margin = !phone && count >= 7 ? captionWidth + 15 : 15;
      const x = Math.min(halfW - zoom * 20 - margin, halfW * (0.78 - 0.18 * sparse));
      seats.forEach((s, i) => {
        const n = Math.min(i, count - i);
        const top = n <= upper;
        const rowsHere = top ? upper + 1 : pairs - upper + Number(count % 2 === 0);
        const row = top ? upper - n : n - upper - 1;
        s.x = !n || n > pairs ? 0 : Math.sign(s.x) * x * (1 - 0.1 * row);
        s.y = (top ? -1 : 1) * (gap + (row + 0.5) * (span - gap) / rowsHere);
      });
    } else if (rows) {
      const pitch = (width - 22) / Math.ceil(count / 2);
      const scale = 1 - 0.24 * sparse;
      const captionRows = count > 6 && !short && !phone;
      zoom = Math.min((pitch * scale - 14) / 40, (room - 10) / 47,
        captionRows ? (halfH - 161) / 48 : 6.5);
      seats.forEach((s) => {
        s.x = (s.x + (room < 138 ? (Math.min(pitch * 0.67, 151) - 3) / 2 : 0)) * scale;
        s.y = Math.sign(s.y) * Math.min(middle + room * (0.54 - 0.06 * sparse) - 10 * Math.abs(s.x / halfW),
          captionRows ? halfH - 120 - 24 * zoom : halfH);
      });
    } else {
      const reach = 1 - sparse * (count <= 3 ? 0.39 : 0.28);
      const rise = 0.94 - sparse * 0.16;
      zoom *= 1 + sparse * (count <= 3 ? 0.67 : 0.42);
      seats.forEach((s) => {
        s.x *= reach;
        if (count <= 3 && s.x)
          s.x = Math.sign(s.x) * Math.max(Math.abs(s.x), 190 + 20 * Math.min(zoom, (halfW - 202) / 40));
        s.y *= rise;
      });
    }

    // Reserve room for the tallest peak, the widest coastline, the progress
    // meter and the controls regardless of which subjects occupy each seat.
    for (const [i, seat] of seats.entries()) {
      const x = Math.abs(seat.x), y = Math.abs(seat.y);
      zoom = Math.min(zoom, (halfW - x - 12) / 20,
        (halfH + seat.y - chrome) / 24, (halfH - seat.y - chrome) / 17);
      if (count > 1)
        zoom = Math.min(zoom, Math.max((x - 190) / 20, (y - 30) / (seat.y > 0 ? 24 : 17)));
      for (const other of seats.slice(0, i)) {
        zoom = Math.min(zoom, Math.max(
          (Math.abs(seat.x - other.x) - 10) / 40,
          (Math.abs(seat.y - other.y) - 10) / 41,
        ));
      }
    }
  }
  const positions = seats.map(({ x, y }): Point3 => [x / zoom, 0, y / (zoom * Math.sin(tilt))]);
  return { positions, seats, zoom, chrome, middle, stack, rows };
}

export type MenuBox = { x: number; y: number; w: number; h: number };
type IslandBox = MenuBox & { centerY: number };

// Projected model extents in world units at the hub camera tilt, including
// the alpine peak, trees and taller structures above the island plateau.
export function islandBox(x: number, y: number, zoom: number, artOrder: number): IslandBox {
  const top = (artOrder === 4 ? 24 : [2, 3, 6].includes(artOrder) ? 21 : 19) * zoom;
  const bottom = 18 * zoom;
  return {
    x,
    y: y + (bottom - top) / 2,
    centerY: y,
    w: (artOrder === 1 ? 40 : 36) * zoom,
    h: top + bottom,
  };
}

export function overlaps(a: MenuBox, b: MenuBox, gap = 0) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w + 2 * gap && Math.abs(a.y - b.y) * 2 < a.h + b.h + 2 * gap;
}

export const menuMinZoom = 0.66;

// The label must sit beyond a supporting line of the projected route.
// Test the nearest corner of the entire rectangle, not just its centre.
export function coursePerimeter(islands: IslandBox[]) {
  const edges = islands.map((p, i) => {
    const next = islands[(i + 1) % islands.length];
    const dx = next.x - p.x,
      dy = next.centerY - p.centerY;
    const length = Math.hypot(dx, dy) || 1;
    return [dy / length, -dx / length];
  });
  const planes = [...edges, [1, 0], [-1, 0], [0, 1], [0, -1]].map(([nx, ny]) => ({
    nx,
    ny,
    limit: Math.max(...islands.map((p) => p.x * nx + p.centerY * ny)),
  }));
  return ({ x, y, w, h }: MenuBox) =>
    planes.some(
      ({ nx, ny, limit }) => x * nx + y * ny - (Math.abs(nx) * w + Math.abs(ny) * h) / 2 >= limit + 7,
    );
}

export function placeCourseLabels(
  seats: Seat[],
  islands: IslandBox[],
  heights: number[],
  reserved: MenuBox[],
  width: number,
  height: number,
) {
  const outside = coursePerimeter(islands);
  const occupied = reserved.filter((r) => r.w && r.h);
  const result: MenuBox[] = [];
  const shallow = seats.every((s) => Math.abs(s.y) > height * 0.19);
  const halfCell = (width - 22) / islands.length;
  // Leave the corners free for adjacent captions. In two-row layouts,
  // start at the right edge where the camera controls limit the space.
  const order = islands
    .map((_, i) => i)
    .sort((a, b) =>
      shallow
        ? islands[b].x - islands[a].x
        : Math.abs(islands[a].x - width / 2) - Math.abs(islands[b].x - width / 2),
    );
  for (const i of order) {
    const { width: w } = seats[i],
      h = heights[i],
      island = islands[i];
    const vertical = island.centerY < height / 2 ? -1 : 1;
    const lateral = island.x < width / 2 ? -1 : 1;
    const offsetX = (island.w + w) / 2 + 8;
    const offsetY = (island.h + h) / 2 + 8;
    let best: MenuBox | undefined,
      cost = Infinity;
    function consider(x: number, y: number) {
      const box = {
        x: clamp(x, w / 2 + 7, width - w / 2 - 7),
        y: clamp(y, h / 2 + 6, height - h / 2 - 28),
        w,
        h,
      };
      let score = Math.hypot(box.x - island.x, box.y - island.centerY);
      if (shallow)
        score +=
          Math.abs(box.x - island.x) * 0.5 +
          Math.max(0, Math.abs(box.x - island.x) - halfCell - 8) * 12;
      if (score >= cost) return;
      if (!outside(box)) score += 2000;
      if ((box.y - height / 2) * (island.centerY - height / 2) < -1) score += 1400;
      if (score >= cost) return;
      for (const other of occupied) {
        if (overlaps(box, other, 4)) score += 5000;
        if (score >= cost) return;
      }
      for (const other of islands) {
        if (overlaps(box, other, shallow ? 0 : 4))
          score +=
            125 +
            2 *
              Math.min(
                (box.w + other.w) / 2 - Math.abs(box.x - other.x) + 4,
                (box.h + other.h) / 2 - Math.abs(box.y - other.y) + 4,
              );
        if (score >= cost) return;
      }
      best = box;
      cost = score;
    }
    // Edge slots are important on shorter screens with two shallow arcs.
    for (const y of [62 + h / 2, height - 54 - h / 2, height - 28 - h / 2, height - 80 - h / 2]) {
      consider(island.x, y);
      if (shallow) {
        for (const side of [-1, 1]) consider(island.x + side * halfCell, y);
        for (const shift of [-0.25, 0.25, -0.5, 0.5]) consider(island.x + shift * w, y);
        consider(width - 120 - w / 2, y);
      }
    }
    for (const sign of [vertical, -vertical]) {
      const y = island.y + sign * offsetY;
      for (const shift of [0, 0.25, -0.25, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
        consider(island.x + lateral * shift * w, y);
      }
      for (const side of [lateral, -lateral]) {
        const x = island.x + side * offsetX;
        for (const rise of [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]) {
          consider(x, island.centerY + sign * rise * offsetY);
        }
      }
    }
    // A tall viewport or an orbit can leave little room beside an island.
    // Search the available perimeter for the nearest remaining clear slot.
    if (cost >= 250) {
      for (let x = w / 2 + 7; x <= width - w / 2; x += 10) {
        for (const y of [7 + h / 2, 61 + h / 2, height - 56 - h / 2, height - 28 - h / 2])
          consider(x, y);
      }
      for (let y = 65 + h / 2; y <= height - h / 2 - 28; y += 12) {
        consider(w / 2 + 7, y);
        consider(width - w / 2 - 7, y);
      }
    }
    occupied.push(best!);
    result[i] = best!;
  }
  return result;
}
