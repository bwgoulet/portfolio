import {
  BoxGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute,
  TubeGeometry, Vector3,
} from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Dimensions = [number, number, number];

function addPiece(pieces: BufferGeometry[], geometry: BufferGeometry, color: string) {
  const tint = new Color(color);
  const colors = new Float32BufferAttribute(geometry.getAttribute("position").count * 3, 3);
  for (let index = 0; index < colors.count; index++) {
    colors.setXYZ(index, tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", colors);
  pieces.push(geometry);
}

function addBox(pieces: BufferGeometry[], size: Dimensions, position: Dimensions, color: string, pitch = 0) {
  const box = new BoxGeometry(...size).rotateX(pitch).translate(...position);
  addPiece(pieces, box, color);
}

function mergePieces(pieces: BufferGeometry[]) {
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  return geometry;
}

const BRIDGE_CENTER_X = 0.31;
const NEAR_SPAN = -8.04;
const FAR_SPAN = -20.16;
const DECK_TOP = 1.27;
const DECK_SAG = 0.16;
const DECK_WIDTH = 1.12;
const RAIL_OFFSET = 0.63;
const RAIL_HEIGHT = 0.53;
const SUPPORT_DROP = 0.15;
const PLANK_COUNT = 30;
const PLANK_COLORS = ["#927556", "#876b50", "#a18462", "#95795c", "#8f7459", "#9b805e"];
const POST = "#715740";
const BEAM = "#80664c";
const ROPE = "#a5977c";
const TIE = "#847357";
const LANDING_BOARD_WIDTH = 1.25;
const LANDING_BOARD_DEPTH = 0.21;
const LANDING_BOARD_START = -7.94;
const LANDING_BOARD_SPACING = 0.228;
const LANDING_BOARD_COUNT = 3;

export const ISLAND_BRIDGE_ENTRANCE = {
  x: BRIDGE_CENTER_X,
  z: LANDING_BOARD_START + (LANDING_BOARD_COUNT - 1) * LANDING_BOARD_SPACING + LANDING_BOARD_DEPTH / 2,
  width: LANDING_BOARD_WIDTH,
};

const sagAt = (t: number) => Math.sin(Math.PI * t);
const deckAt = (t: number) => DECK_TOP - DECK_SAG * sagAt(t);
const railAt = (t: number) => deckAt(t) + RAIL_HEIGHT - 0.045 * sagAt(t);
const spanAt = (t: number) => NEAR_SPAN + (FAR_SPAN - NEAR_SPAN) * t;

function addRope(pieces: BufferGeometry[], x: number, yAt: (t: number) => number, radius: number) {
  const points = Array.from({ length: 17 }, (_, index) => {
    const t = index / 16;
    return new Vector3(x, yAt(t), spanAt(t));
  });
  addPiece(pieces, new TubeGeometry(new CatmullRomCurve3(points), 28, radius, 5, false), ROPE);
}

function addLandingDetails(pieces: BufferGeometry[]) {
  const { x, z } = ISLAND_BRIDGE_ENTRANCE;
  // Tuck the stones and reeds into the turf rim beside the worn trail.
  const stones = [
    { position: [1.47, 1.31, -0.15], scale: [0.29, 0.18, 0.23], yaw: 0.24, color: "#687473" },
    { position: [2.00, 1.29, -0.02], scale: [0.21, 0.15, 0.19], yaw: -0.4, color: "#78817b" },
    { position: [1.73, 1.27, 0.24], scale: [0.16, 0.11, 0.13], yaw: 0.75, color: "#626d6a" },
  ] as const;
  for (const { position: [dx, y, dz], scale: [sx, sy, sz], yaw, color } of stones) {
    const stone = new DodecahedronGeometry(1).scale(sx, sy, sz).rotateY(yaw).translate(x + dx, y, z + dz);
    // Match the bridge's indexed geometry while retaining the stone's flat faces.
    stone.setIndex(Array.from({ length: stone.getAttribute("position").count }, (_, index) => index));
    addPiece(pieces, stone, color);
  }

  const reeds = [
    [-0.10, 0.03, 0.28, 0.22, "#586e48"],
    [-0.055, -0.035, 0.39, 0.12, "#718052"],
    [0, 0.015, 0.42, -0.09, "#586e48"],
    [0.062, -0.024, 0.34, -0.21, "#718052"],
    [0.11, 0.01, 0.26, -0.29, "#586e48"],
  ] as const;
  for (const [dx, dz, height, lean, color] of reeds) {
    const reed = new ConeGeometry(0.028, height, 3)
      .translate(0, height / 2, 0).rotateZ(lean).rotateY(0.3)
      .translate(x + 1.93 + dx, 1.22, z - 0.14 + dz);
    addPiece(pieces, reed, color);
  }
}

export function createBridgeGeometry() {
  const pieces: BufferGeometry[] = [];
  const span = NEAR_SPAN - FAR_SPAN;
  const spacing = span / PLANK_COUNT;

  for (let plank = 0; plank < PLANK_COUNT; plank++) {
    const t = (plank + 0.5) / PLANK_COUNT;
    const height = deckAt(t);
    const z = spanAt(t);
    const pitch = -Math.atan(Math.PI * DECK_SAG * Math.cos(Math.PI * t) / span);
    addBox(pieces, [DECK_WIDTH, 0.105, spacing - 0.028],
      [BRIDGE_CENTER_X, height - 0.0525, z], PLANK_COLORS[plank % PLANK_COLORS.length], pitch);
    if (plank % 2 === 0) {
      addBox(pieces, [1.44, 0.12, 0.145], [BRIDGE_CENTER_X, height - SUPPORT_DROP, z], BEAM);
    }
  }

  for (const side of [-1, 1]) {
    const x = BRIDGE_CENTER_X + side * RAIL_OFFSET;
    addRope(pieces, x, railAt, 0.028);
    addRope(pieces, x, (t) => deckAt(t) - SUPPORT_DROP, 0.027);

    for (let plank = 0; plank < PLANK_COUNT; plank += 2) {
      const t = (plank + 0.5) / PLANK_COUNT;
      const top = railAt(t);
      const bottom = deckAt(t) - SUPPORT_DROP;
      addPiece(pieces, new CylinderGeometry(0.014, 0.014, top - bottom, 5)
        .translate(x, (top + bottom) / 2, spanAt(t)), TIE);
    }

    for (const z of [NEAR_SPAN, FAR_SPAN]) {
      addBox(pieces, [0.145, 0.86, 0.18], [x, 1.41, z], POST);
      for (const y of [DECK_TOP + RAIL_HEIGHT, DECK_TOP - SUPPORT_DROP]) {
        addPiece(pieces, new CylinderGeometry(0.124, 0.124, 0.073, 8).translate(x, y, z), ROPE);
      }
    }
  }

  // The island landing overlaps the turf edge. The far stone slab beds into the rock.
  addBox(pieces, [1.49, 0.17, 0.22], [BRIDGE_CENTER_X, 1.10, -7.96], BEAM);
  for (let board = 0; board < LANDING_BOARD_COUNT; board++) {
    addBox(pieces, [LANDING_BOARD_WIDTH, 0.14, LANDING_BOARD_DEPTH],
      [BRIDGE_CENTER_X, 1.20, LANDING_BOARD_START + board * LANDING_BOARD_SPACING], PLANK_COLORS[board]);
  }
  addLandingDetails(pieces);
  addBox(pieces, [1.58, 0.67, 0.58], [BRIDGE_CENTER_X, 0.64, -20.51], "#616c6e");
  addBox(pieces, [1.43, 0.26, 0.68], [BRIDGE_CENTER_X, 1.11, -20.49], "#838a88");
  addBox(pieces, [1.20, 0.14, 0.17], [BRIDGE_CENTER_X, 1.22, -20.22], BEAM);

  return mergePieces(pieces);
}

export const TRAIL_SIGN_FACE_Z = 0.086;
export const TRAIL_SIGN_HEIGHT = 0.96;

export function createTrailSignGeometry() {
  const pieces: BufferGeometry[] = [];
  addBox(pieces, [0.15, 1.23, 0.17], [0, 0.48, -0.055], POST);
  addBox(pieces, [1.40, 0.37, 0.115], [0, TRAIL_SIGN_HEIGHT, TRAIL_SIGN_FACE_Z - 0.0575], "#674a33");
  // Narrow exposed edge of the plank and a brace at the post.
  addBox(pieces, [1.37, 0.027, 0.11], [0, TRAIL_SIGN_HEIGHT + 0.194, TRAIL_SIGN_FACE_Z - 0.058], "#947354");
  addBox(pieces, [0.56, 0.105, 0.105], [0, 0.79, -0.095], BEAM);
  for (const x of [-0.55, 0.55]) {
    addPiece(pieces, new CylinderGeometry(0.025, 0.027, 0.018, 7)
      .rotateX(Math.PI / 2).translate(x, TRAIL_SIGN_HEIGHT, TRAIL_SIGN_FACE_Z + 0.002), "#605648");
  }
  return mergePieces(pieces);
}
