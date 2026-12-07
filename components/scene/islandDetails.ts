import {
  BufferGeometry, Color, DodecahedronGeometry, Float32BufferAttribute, IcosahedronGeometry, MathUtils,
  type ColorRepresentation,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type PlantPlacement = readonly [x: number, z: number, scale: number, yaw: number];
type Point = [number, number, number];

// Set the bases just below the flat turf cap.
const PLANT_BASE = 1.24;
const PLANTINGS = [
  { // Under the large left pine.
    ferns: [[-7.64, -3.86, 0.94, 0.43], [-6.64, -3.99, 0.67, -0.84]],
    shrubs: [[-7.09, -4.48, 1.04, 1.2]],
    stones: [[-7.4, -3.61, 0.82, -0.2], [-7.68, -3.51, 0.49, 0.9]],
  },
  { // Beside the cabin rock, away from the threshold.
    ferns: [[2.48, -2.02, 0.69, 1.3], [2.94, -1.14, 0.82, -0.52]],
    shrubs: [[3.07, -2.03, 0.72, -0.67]],
    stones: [[2.59, -1.16, 0.51, 0.98], [3.35, -1.56, 0.67, 2.2]],
  },
  { // Just inside the far-right shoreline.
    ferns: [[10.25, -3.55, 0.78, -0.36], [10.97, -3.04, 1.03, 0.82]],
    shrubs: [[10.78, -3.57, 0.88, 1.8]],
    stones: [[10.97, -3.64, 1.12, 0.28], [10.62, -3.19, 0.67, -1.2]],
  },
] as const;

const FRONDS = [
  [0, 0.48, 0.34], [1.17, 0.42, 0.31], [2.54, 0.51, 0.28],
  [3.91, 0.45, 0.36], [5.18, 0.39, 0.32],
];
const FROND_STEPS = [0, 0.19, 0.31, 0.43, 0.55, 0.67, 0.79, 0.91, 1];
const FERN_STEM = new Color("#426647");
const FERN_LIGHT = new Color("#659257");
const FERN_SHADE = new Color("#4f7b50");

function fernGeometry([x, z, scale, yaw]: PlantPlacement) {
  const positions: number[] = [];
  const colors: number[] = [];
  const triangle = (a: Point, b: Point, c: Point, tint: Color) => {
    positions.push(...a, ...b, ...c);
    colors.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
  };

  for (const [angle, reach, rise] of FRONDS) {
    const cos = Math.cos(angle + yaw);
    const sin = Math.sin(angle + yaw);
    const point = (t: number, side: number): Point => [
      x + scale * (reach * t * cos - side * sin),
      PLANT_BASE + scale * (rise * Math.sin(t * 2.35) - Math.abs(side) * 0.28),
      z + scale * (reach * t * sin + side * cos),
    ];

    for (let i = 1; i < FROND_STEPS.length; i++) {
      const start = FROND_STEPS[i - 1];
      const end = FROND_STEPS[i];
      const startWidth = 0.008 * (1 - start);
      const endWidth = 0.008 * (1 - end);
      const a = point(start, -startWidth);
      const b = point(start, startWidth);
      const c = point(end, endWidth);
      triangle(a, b, c, FERN_STEM);
      if (end === 1) continue;
      triangle(a, c, point(end, -endWidth), FERN_STEM);

      const leaflet = 0.14 * Math.sin(end * Math.PI);
      const heel = point(end - 0.075, 0);
      const toe = point(end + 0.024, 0);
      const tip = Math.min(1, end + 0.09);
      triangle(heel, point(tip, leaflet), toe, FERN_LIGHT);
      triangle(heel, toe, point(tip, -leaflet), FERN_SHADE);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function tintPiece(geometry: BufferGeometry, color: string) {
  const tint = new Color(color);
  const colors = new Float32BufferAttribute(geometry.getAttribute("position").count * 3, 3);
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
  geometry.setAttribute("color", colors);
  geometry.deleteAttribute("uv");
  return geometry;
}

const SHRUB_LOBES = [
  { offset: [0, 0.21, 0], size: [0.29, 0.25, 0.24], color: "#526f4d" },
  { offset: [-0.23, 0.14, 0.06], size: [0.19, 0.17, 0.19], color: "#45664c" },
  { offset: [0.2, 0.15, -0.075], size: [0.22, 0.17, 0.18], color: "#648051" },
];

export function createIslandGreenery() {
  const pieces: BufferGeometry[] = [];
  for (const group of PLANTINGS) {
    for (const fern of group.ferns) pieces.push(fernGeometry(fern));

    for (const [x, z, scale, yaw] of group.shrubs) {
      for (const { offset: [dx, dy, dz], size: [sx, sy, sz], color } of SHRUB_LOBES) {
        const lobe = new IcosahedronGeometry(1)
          .scale(sx, sy, sz).translate(dx, dy, dz).rotateY(yaw)
          .scale(scale, scale, scale).translate(x, PLANT_BASE, z);
        pieces.push(tintPiece(lobe, color));
      }
    }

    for (const [x, z, scale, yaw] of group.stones) {
      const stone = new DodecahedronGeometry(1)
        .scale(0.23 * scale, 0.14 * scale, 0.17 * scale).rotateY(yaw)
        .translate(x, PLANT_BASE + 0.035 * scale, z);
      pieces.push(tintPiece(stone, scale > 0.75 ? "#687572" : "#7b8178"));
    }
  }

  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  return geometry;
}

// Each section describes the ridge and its distance from the shore on either side.
const HEADLAND_SECTIONS = [
  [46, -49, 0, 0], [49, -50, 0.58, 1.7], [53, -52, 1.35, 2.8],
  [57, -51.5, 1.02, 3.6], [64, -52, 2.2, 5], [70, -54, 1.78, 5.6],
  [76, -55, 2.64, 6.7], [82, -57, 3.5, 7.6], [90, -61, 2.75, 8.6],
  [103, -63, 3.35, 10], [116, -69, 2.7, 12], [139, -74, 3.05, 14],
  [170, -77, 2.3, 17], [191, -86, 0, 0],
];

export function createDistantHeadland(lakeLevel: number, horizonColor: ColorRepresentation) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const baseY = lakeLevel - 0.12;
  const haze = new Color(horizonColor);
  const shore = new Color("#708596");
  const ridge = new Color("#637d96");
  const tint = new Color();

  HEADLAND_SECTIONS.forEach(([x, z, rise, inset], i) => {
    positions.push(x, baseY, z + inset, x, baseY + rise, z, x, baseY, z - inset);
    const distanceHaze = MathUtils.smoothstep(x, 46, 191) * 0.44;
    for (const [base, blend] of [[shore, 0.18], [ridge, 0.12], [shore, 0.24]] as const) {
      tint.copy(base).lerp(haze, blend + distanceHaze);
      colors.push(tint.r, tint.g, tint.b);
    }
    if (i === 0) return;

    const near = (i - 1) * 3;
    const far = i * 3;
    if (inset > 0) indices.push(near, far, far + 1, near + 1, far + 1, far + 2);
    if (i > 1) indices.push(near, far + 1, near + 1, near + 1, far + 2, near + 2);
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}
