import {
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  MathUtils,
  RingGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SCENE_ANCHORS } from "@/config/sceneConfig";

export type PinePlacement = { position: [number, number, number]; scale: number };

export const CLEARING_PINES: PinePlacement[] = [
  { position: [4.9, 1.13, -4.6], scale: 0.6 },
  { position: [-7.3, 1.11, -4.6], scale: 1 },
  { position: [2.6, 1.08, -2.35], scale: 0.8 },
];

export const FOREST_PINES: PinePlacement[] = [
  ...CLEARING_PINES,
  { position: [-7.5, 1.08, 1.8], scale: 0.7 },
  { position: [-9.5, 1.08, -2], scale: 0.9 },
  { position: [-6, 1.08, -2], scale: 1.1 },
  { position: [9, 1.08, -2], scale: 1.1 },
  { position: [8, 1.08, 2], scale: 1.1 },
];

export const FOREST_FLOOR_CENTER_Z = 10;
const CAP_RADIUS = 8.9;
const CAP_RINGS = 18;
const TERRAIN_HEIGHT = 0.25;
const TRAIL_ENTRANCE = { x: 1.02, z: -6.7 };

const EDGE = new Color("#bfd19c");
const OPEN_GROUND = new Color("#b5c093");
const CANOPY_SOIL = new Color("#898c70");
const MOSS = new Color("#89b674");
const WORN_EARTH = new Color("#e4d4ad");

function sampleFloorColor(x: number, z: number, pines: PinePlacement[], color: Color) {
  let canopy = 0;
  let moss = 0;
  const unevenness = 0.24 * Math.sin(1.5 * x + 0.7 * z) + 0.13 * Math.sin(x - 1.8 * z);

  for (const { position: [pineX, , pineZ], scale } of pines) {
    const dx = x - pineX;
    const dz = z - pineZ;
    const canopyDistance = Math.hypot(dx * 0.9, dz) + unevenness;
    const baseDistance = Math.hypot(dx - 0.35, dz + 0.25) + unevenness;
    canopy = Math.max(canopy, 1 - MathUtils.smoothstep(canopyDistance, 0.7, 0.9 + 3.4 * scale));
    moss = Math.max(moss, 1 - MathUtils.smoothstep(baseDistance, 0.28, 0.5 + 1.6 * scale));
  }

  const [startX, , startZ] = SCENE_ANCHORS.trailStart;
  const progress = MathUtils.clamp((startZ - z) / (startZ - TRAIL_ENTRANCE.z), 0, 1);
  const centerX = MathUtils.lerp(startX, TRAIL_ENTRANCE.x, progress)
    + 0.65 * Math.sin(2 * Math.PI * progress) * Math.sin(Math.PI * progress);
  const halfWidth = 0.76 + 0.22 * Math.sin(z * 1.35) + 0.15 * Math.sin(z * 2.45 + 0.7);
  const trail = (1 - MathUtils.smoothstep(Math.abs(x - centerX) + unevenness, halfWidth * 0.45, halfWidth + 0.8))
    * MathUtils.smoothstep(z, -7.7, -6.65)
    * (1 - MathUtils.smoothstep(z, 2.6, 5.4));
  const clearingDistance = Math.hypot((x - 0.7) / 5.8, (z - 1.6) / 4.1);
  const clearing = 1 - MathUtils.smoothstep(clearingDistance, 0.28, 1.1);
  const rim = MathUtils.smoothstep(Math.hypot(x, z - FOREST_FLOOR_CENTER_Z), 16.2, CAP_RADIUS * 2);

  color.copy(OPEN_GROUND)
    .lerp(CANOPY_SOIL, canopy * 0.86)
    .lerp(MOSS, moss * 0.83)
    .lerp(WORN_EARTH, Math.max(trail * 0.88, clearing * 0.32))
    .lerp(EDGE, rim);
}

export function createForestFloor(geometryDetail: number, pines: PinePlacement[]) {
  const segments = Math.round(96 * geometryDetail);
  const side = new CylinderGeometry(
    CAP_RADIUS, 10.2, TERRAIN_HEIGHT, segments,
    Math.max(2, Math.round(8 * geometryDetail)), false, Math.PI, Math.PI,
  );
  // Replace only the triangle fan on top. Keep the original boundary, side wall and bottom.
  const topGroup = side.groups[1];
  const sideIndices = Array.from(side.index!.array);
  sideIndices.splice(topGroup.start, topGroup.count);
  side.setIndex(sideIndices);
  side.clearGroups();

  const cap = new RingGeometry(0, CAP_RADIUS, segments, CAP_RINGS, Math.PI / 2, Math.PI);
  cap.rotateX(-Math.PI / 2).translate(0, TERRAIN_HEIGHT / 2, 0);
  const positions = cap.getAttribute("position");
  const uv = cap.getAttribute("uv");
  const capColors = new Float32BufferAttribute(positions.count * 3, 3);
  const tint = new Color();
  for (let index = 0; index < positions.count; index++) {
    // Match the original cylinder cap UVs and sample color in scene coordinates.
    uv.setXY(index, 1 - uv.getY(index), uv.getX(index));
    sampleFloorColor(-2 * positions.getZ(index), FOREST_FLOOR_CENTER_Z + 2 * positions.getX(index), pines, tint);
    capColors.setXYZ(index, tint.r, tint.g, tint.b);
  }
  cap.setAttribute("color", capColors);

  const sideColors = new Float32BufferAttribute(side.getAttribute("position").count * 3, 3);
  for (let index = 0; index < sideColors.count; index++) {
    sideColors.setXYZ(index, EDGE.r, EDGE.g, EDGE.b);
  }
  side.setAttribute("color", sideColors);

  const geometry = mergeGeometries([side, cap]);
  side.dispose();
  cap.dispose();
  return geometry;
}
