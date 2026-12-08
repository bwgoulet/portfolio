import {
  Box3,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Float32BufferAttribute,
  Mesh,
  Raycaster,
  SRGBColorSpace,
  Vector3,
  type Group,
} from "three";
import type { ProjectMarkerView } from "./projectMarkerMotion";
import type { ProjectMedal } from "./projectNotes";

export type ProjectMarkerOrigin = {
  finish: HTMLCanvasElement;
  stamp: HTMLCanvasElement;
  name: HTMLCanvasElement;
  medal: HTMLCanvasElement | null;
  getView: () => ProjectMarkerView | null;
  setLifted: (lifted: boolean) => void;
};

const symbols = {
  cloudify: "M8 25a6 6 0 0 1-1-12 9 9 0 0 1 17-2 7 7 0 0 1 0 14Z",
  "fast-wallet": "M5 7h21a3 3 0 0 1 3 3v2h-8a4 4 0 0 0 0 8h8v3a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Zm16 7h9v4h-9a2 2 0 0 1 0-4Z",
  brevity: "M2 6h28v20H2Zm3 3 11 9L27 9h-4l-7 6-7-6Z",
  "unc-smash": "M9 9h14c4 0 6 3 7 7l1 5c1 4-3 6-6 3l-4-3H11l-4 3c-3 3-7 1-6-3l1-5c1-4 3-7 7-7Zm0 3v3H6v2h3v3h2v-3h3v-2h-3v-3Zm13 2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Zm4 3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z",
  portfolio: "M1 27 13 6l6 10 4-6 8 17ZM10 15l3-3 3 3-3-6Z",
  "poker-tracker": "M16 2C12 8 2 13 2 20c0 5 6 8 11 4l-2 6h10l-2-6c5 4 11 1 11-4 0-7-10-12-14-18Z",
} as const;

export type ProjectMarkerId = keyof typeof symbols;

function markerCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  return canvas;
}

function paintMedal({ place }: ProjectMedal) {
  const canvas = markerCanvas();
  const paint = canvas.getContext("2d");
  if (!paint) return canvas;

  paint.translate(369, 126);
  const ribbon = new Path2D("M-19-46 Q0-52 19-46 L13-31 L5-22 H-5 L-13-31 Z");
  paint.shadowColor = "#38290f80";
  paint.shadowOffsetY = 3;
  paint.shadowBlur = 4;
  paint.fillStyle = "#4b5549";
  paint.fill(ribbon);
  paint.shadowColor = "transparent";
  paint.fillStyle = "#ada17d";
  paint.fill(new Path2D("M-4-48 H4 L3-24 H-3 Z"));
  paint.strokeStyle = "#282f26";
  paint.lineWidth = 1.5;
  paint.stroke(ribbon);

  const gold = place === 1;
  const edge = gold ? "#75501d" : "#545952";
  const glint = gold ? "#ffdf92" : "#f5f3df";
  const metal = paint.createLinearGradient(-14, -25, 16, 27);
  metal.addColorStop(0, glint);
  metal.addColorStop(0.63, gold ? "#cda351" : "#bec1b6");
  metal.addColorStop(1, gold ? "#a97b36" : "#91968c");
  paint.beginPath();
  paint.arc(0, 0, 30, 0, Math.PI * 2);
  paint.fillStyle = metal;
  paint.shadowColor = "#38290f99";
  paint.shadowOffsetY = 3;
  paint.shadowBlur = 4;
  paint.fill();
  paint.shadowColor = "transparent";
  paint.strokeStyle = edge;
  paint.lineWidth = 2;
  paint.stroke();
  paint.beginPath();
  paint.arc(0, 0, 25, 0, Math.PI * 2);
  paint.lineWidth = 1.5;
  paint.strokeStyle = glint;
  paint.stroke();
  paint.font = "800 35px 'Segoe UI', Arial, sans-serif";
  paint.textAlign = "center";
  paint.textBaseline = "middle";
  paint.fillStyle = gold ? "#442c12" : "#363b36";
  paint.fillText(String(place), 0, 2);
  return canvas;
}

export function createTrailMarkerFaces(id: string, title: string, medal?: ProjectMedal) {
  const finish = markerCanvas();
  const context = finish.getContext("2d");
  if (context) {
    const metal = context.createLinearGradient(65, 25, 425, 490);
    metal.addColorStop(0, "#e3c994");
    metal.addColorStop(0.55, "#c7a66c");
    metal.addColorStop(1, "#927448");
    context.beginPath();
    context.arc(256, 256, 256, 0, Math.PI * 2);
    context.fillStyle = metal;
    context.fill();
    context.save();
    context.clip();
    // Keep the weathering quiet so the stamped shapes read at a distance.
    for (let i = 0; i < 460; i += 1) {
      context.fillStyle = i % 2 ? "#49331818" : "#fff0cd28";
      context.fillRect((i * 239) % 512, (i * 157) % 512, 2 + i % 6, 1 + i % 2);
    }
    for (const [radius, color] of [[233, "#76542f"], [226, "#f5d8a2"]] as const) {
      context.beginPath();
      context.arc(256, 256, radius, 0, Math.PI * 2);
      context.lineWidth = 3;
      context.strokeStyle = color;
      context.stroke();
    }
    context.restore();
  }

  const stamp = markerCanvas();
  const engraving = stamp.getContext("2d");
  if (engraving) {
    const symbol = symbols[id as ProjectMarkerId];
    if (symbol) {
      const path = new Path2D(symbol);
      engraving.save();
      engraving.translate(176, 105);
      engraving.scale(5, 5);
      engraving.save();
      engraving.translate(0.4, 0.4);
      engraving.fillStyle = "#f4dca8";
      engraving.fill(path, "evenodd");
      engraving.restore();
      engraving.fillStyle = "#563c21";
      engraving.fill(path, "evenodd");
      engraving.restore();
    }
  }
  const name = markerCanvas();
  const lettering = name.getContext("2d");
  if (lettering) {
    lettering.textAlign = "center";
    lettering.textBaseline = "alphabetic";
    lettering.font = "700 48px 'Segoe UI', Arial, sans-serif";
    lettering.fillStyle = "#f4dca8";
    lettering.fillText(title, 257, 346, 388);
    lettering.fillStyle = "#382613";
    lettering.fillText(title, 256, 344, 388);
  }
  return { finish, stamp, name, medal: medal ? paintMedal(medal) : null };
}

export function createTrailMarkerArtwork(id: ProjectMarkerId, title: string, medal?: ProjectMedal) {
  const faces = createTrailMarkerFaces(id, title, medal);
  const artwork = markerCanvas();
  const context = artwork.getContext("2d");
  context?.drawImage(faces.finish, 0, 0);
  context?.drawImage(faces.stamp, 0, 0);
  context?.drawImage(faces.name, 0, 0);
  if (faces.medal) context?.drawImage(faces.medal, 0, 0);
  const texture = new CanvasTexture(artwork);
  texture.colorSpace = SRGBColorSpace;
  return { ...faces, texture };
}

const RADIUS = 0.176;
const BEVEL = 0.005;
const SEGMENTS = 64;
export const TRAIL_MARKER_FACE_RADIUS = RADIUS - BEVEL;
export const TRAIL_MARKER_DIAMETER = TRAIL_MARKER_FACE_RADIUS * 2;

type RimPoint = { x: number; z: number };

function cutEdges(stump: Group, scale: number) {
  const edges: [RimPoint, RimPoint][] = [];
  stump.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const { index, attributes: { position } } = child.geometry;
    const vertices = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld).multiplyScalar(scale)
    );
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const a = vertices[index?.getX(i) ?? i];
      const b = vertices[index?.getX(i + 1) ?? i + 1];
      const c = vertices[index?.getX(i + 2) ?? i + 2];
      edges.push([a, b], [b, c], [c, a]);
    }
  });
  return edges;
}

export function fitTrailMarkerToStump(stump: Group, scale: number) {
  stump.updateWorldMatrix(true, true);
  const bounds = new Box3().setFromObject(stump);
  const faceY = bounds.max.y * scale + 0.004;
  const edges = cutEdges(stump, scale);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const outline = Array.from({ length: SEGMENTS }, (_, index) => {
    const angle = index / SEGMENTS * Math.PI * 2;
    return { x: RADIUS * Math.cos(angle), z: RADIUS * Math.sin(angle) };
  });

  const positions: number[] = [];
  for (const [index, start] of outline.entries()) {
    const end = outline[(index + 1) % SEGMENTS];
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const splits = new Set([0]);
    // Split the rim where it crosses a wood triangle so the underside follows the cut.
    for (const [a, b] of edges) {
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      const det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) continue;
      const t = ((a.x - start.x) * ez - (a.z - start.z) * ex) / det;
      const u = ((a.x - start.x) * dz - (a.z - start.z) * dx) / det;
      if (t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1) splits.add(t);
    }
    for (const fraction of [...splits].sort((a, b) => a - b)) {
      const x = start.x + fraction * dx;
      const z = start.z + fraction * dz;
      ray.ray.origin.set(x / scale, bounds.max.y + 1, z / scale);
      const surface = ray.intersectObject(stump, true)[0];
      const bottomY = surface ? surface.point.y * scale + 0.00005 : faceY - 0.008;
      const inset = (TRAIL_MARKER_FACE_RADIUS - 0.0005) / RADIUS;
      positions.push(x, bottomY, z, x, faceY - 0.0025, z, x * inset, faceY, z * inset);
    }
  }

  const indices: number[] = [];
  const count = positions.length / 9;
  for (let i = 0; i < count; i += 1) {
    const a = i * 3;
    const b = (i + 1) % count * 3;
    indices.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
  }

  const rim = new BufferGeometry();
  rim.setAttribute("position", new Float32BufferAttribute(positions, 3));
  rim.setIndex(indices);
  rim.computeVertexNormals();
  return { faceY, rim, face: new CircleGeometry(TRAIL_MARKER_FACE_RADIUS, SEGMENTS) };
}
