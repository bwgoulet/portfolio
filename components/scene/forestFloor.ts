import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  MathUtils,
  RingGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SCENE_ANCHORS } from "@/config/sceneConfig";
import { ISLAND_BRIDGE_ENTRANCE } from "./trailGeometry";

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
export const FOREST_FLOOR_RADIUS = CAP_RADIUS * 2;
export const LAKE_LEVEL = -0.12;
export const ISLAND_BANK = {
  innerRadius: 20.25,
  outerRadius: 21.55,
  innerHeight: 0.785,
  outerHeight: -0.235,
};
const CAP_RINGS = 18;
const TERRAIN_HEIGHT = 0.25;
const TRAIL_CURVE_END = { x: 1.02, z: -6.7 };

const EDGE = new Color("#bbdfcd");
const OPEN_GROUND = new Color("#d8f0ed");
const CANOPY_GREEN = new Color("#9dbdb2");
const MOSS = new Color("#b7dfca");
const SUNLIT_GREEN = new Color("#f0fae3");
const DAMP_GROUND = new Color("#98c7c2");
// Vertex color multiplies the green tile. Restore earth tones only where cover is worn away.
const WORN_EARTH = new Color().setRGB(1.42, 0.43, 0.47);
const BANK_JOIN_DAMPNESS = 0.23;

function forestFloorUv(x: number, z: number): [number, number] {
  return [
    0.5 - x / (2 * FOREST_FLOOR_RADIUS),
    0.5 + (z - FOREST_FLOOR_CENTER_Z) / (2 * FOREST_FLOOR_RADIUS),
  ];
}

export function createIslandBank(geometryDetail: number) {
  const angularSegments = Math.round(96 * geometryDetail);
  const radialSegments = 5;
  const { innerRadius, outerRadius, innerHeight, outerHeight } = ISLAND_BANK;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const color = new Color();

  for (let ring = 0; ring <= radialSegments; ring++) {
    const progress = ring / radialSegments;
    const radius = MathUtils.lerp(innerRadius, outerRadius, progress);
    const height = MathUtils.lerp(innerHeight, outerHeight, progress);
    for (let segment = 0; segment <= angularSegments; segment++) {
      const angle = Math.PI + (segment / angularSegments) * Math.PI;
      const x = -Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius + FOREST_FLOOR_CENTER_Z;
      // Lower the bank below the existing bridge's deck and ropes.
      const underBridge = (1 - MathUtils.smoothstep(Math.abs(x - 0.31), 1.45, 2.65))
        * (1 - MathUtils.smoothstep(z, -10, -8));
      const clearance = 0.12 * underBridge * (1 - MathUtils.smoothstep(progress, 0.55, 1));
      const dampEdge = 0.1 * Math.sin(x * 0.71 + z * 0.45) + 0.07 * Math.sin(z * 1.9 - x * 1.2);
      const wet = MathUtils.smoothstep(progress + dampEdge * MathUtils.smoothstep(progress, 0, 0.3), 0.16, 0.93);
      color.copy(EDGE).lerp(DAMP_GROUND, MathUtils.lerp(BANK_JOIN_DAMPNESS, 0.78, wet));
      positions.push(x, height - clearance, z);
      colors.push(color.r, color.g, color.b);
      uvs.push(...forestFloorUv(x, z));
    }
  }

  const rowLength = angularSegments + 1;
  for (let ring = 0; ring < radialSegments; ring++) {
    for (let segment = 0; segment < angularSegments; segment++) {
      const near = ring * rowLength + segment;
      const far = near + rowLength;
      indices.push(near, far, far + 1, near, far + 1, near + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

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
  const progress = MathUtils.clamp((startZ - z) / (startZ - TRAIL_CURVE_END.z), 0, 1);
  const curveX = MathUtils.lerp(startX, TRAIL_CURVE_END.x, progress)
    + 0.65 * Math.sin(2 * Math.PI * progress) * Math.sin(Math.PI * progress);
  const halfWidth = 0.56 + 0.13 * Math.sin(z * 1.35) + 0.1 * Math.sin(z * 2.45 + 0.7);
  const landing = ISLAND_BRIDGE_ENTRANCE;
  const approach = 1 - MathUtils.smoothstep(z, landing.z + 0.35, landing.z + 1.65);
  const centerX = MathUtils.lerp(curveX, landing.x, approach);
  const landingHalfWidth = landing.width / 2;
  const core = MathUtils.lerp(halfWidth * 0.49, landingHalfWidth * 0.8, approach);
  const shoulder = MathUtils.lerp(halfWidth + 0.65, landingHalfWidth + 0.42, approach);
  const distance = Math.abs(x - centerX) + unevenness * MathUtils.lerp(0.5, 0.15, approach);
  // Keep the worn color under the first board so the vertex blend can't leave a grass seam.
  const trail = (1 - MathUtils.smoothstep(distance, core, shoulder))
    * MathUtils.smoothstep(z, landing.z - 1.2, landing.z - 0.6)
    * (1 - MathUtils.smoothstep(z, -2.8, -1.3));
  const [cabinX, , cabinZ] = SCENE_ANCHORS.cabin;
  const thresholdDistance = Math.hypot((x - (cabinX - 0.53)) / 1.1, (z - (cabinZ + 1.13)) / 0.89);
  const threshold = 1 - MathUtils.smoothstep(thresholdDistance + unevenness * 0.3, 0.37, 1.28);
  const [fireX, , fireZ] = SCENE_ANCHORS.campfire;
  const fireRingDistance = Math.hypot((x - fireX) / 1.21, (z - fireZ) / 1.06);
  const fireRing = 1 - MathUtils.smoothstep(fireRingDistance + unevenness * 0.3, 0.48, 1.37);
  const worn = Math.max(trail, threshold, fireRing);
  const sunlit = (1 - canopy) * (0.27 + 0.18 * Math.sin(x * 0.48 - z * 0.27));
  const rim = MathUtils.smoothstep(Math.hypot(x, z - FOREST_FLOOR_CENTER_Z), 16.2, FOREST_FLOOR_RADIUS);

  color.copy(OPEN_GROUND)
    .lerp(SUNLIT_GREEN, sunlit)
    .lerp(CANOPY_GREEN, canopy * 0.82)
    .lerp(MOSS, moss * 0.78)
    .lerp(EDGE, rim)
    .lerp(WORN_EARTH, worn * 0.92);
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
    const x = -2 * positions.getZ(index);
    const z = FOREST_FLOOR_CENTER_Z + 2 * positions.getX(index);
    uv.setXY(index, ...forestFloorUv(x, z));
    sampleFloorColor(x, z, pines, tint);
    capColors.setXYZ(index, tint.r, tint.g, tint.b);
  }
  cap.setAttribute("color", capColors);

  const sidePositions = side.getAttribute("position");
  const sideUv = side.getAttribute("uv");
  const sideColors = new Float32BufferAttribute(sidePositions.count * 3, 3);
  for (let index = 0; index < sideColors.count; index++) {
    sideUv.setXY(index, ...forestFloorUv(-2 * sidePositions.getZ(index), FOREST_FLOOR_CENTER_Z + 2 * sidePositions.getX(index)));
    const damp = 1 - MathUtils.smoothstep(sidePositions.getY(index), -0.125, -0.035);
    tint.copy(EDGE).lerp(DAMP_GROUND, BANK_JOIN_DAMPNESS * damp);
    sideColors.setXYZ(index, tint.r, tint.g, tint.b);
  }
  side.setAttribute("color", sideColors);

  const geometry = mergeGeometries([side, cap]);
  side.dispose();
  cap.dispose();
  return geometry;
}
