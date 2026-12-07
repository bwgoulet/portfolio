import { Vector3, type Camera, type Mesh } from "three";

type ScreenPoint = { x: number; y: number };
export type LandmarkPlaneAnchor = {
  center: ScreenPoint;
  horizontal: ScreenPoint;
  vertical: ScreenPoint;
};

export function fitLandmarkAnchor(anchor: LandmarkPlaneAnchor, bounds: DOMRect) {
  const { center, horizontal, vertical } = anchor;
  return {
    xx: horizontal.x / bounds.width,
    xy: horizontal.y / bounds.width,
    yx: vertical.x / bounds.height,
    yy: vertical.y / bounds.height,
    x: center.x - (horizontal.x + vertical.x) / 2 - bounds.left,
    y: center.y - (horizontal.y + vertical.y) / 2 - bounds.top,
  };
}

export function projectLandmarkPlane(
  mesh: Mesh,
  camera: Camera,
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): LandmarkPlaneAnchor | null {
  if (!mesh.parent || !canvas.isConnected || document.visibilityState === "hidden") return null;
  const viewport = canvas.getBoundingClientRect();
  if (!viewport.width || !viewport.height) return null;

  mesh.updateWorldMatrix(true, false);
  camera.updateWorldMatrix(true, false);
  const project = (x: number, y: number) => new Vector3(x, y, 0).applyMatrix4(mesh.matrixWorld).project(camera);
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const corners = [
    project(-halfWidth, halfHeight), project(halfWidth, halfHeight),
    project(-halfWidth, -halfHeight), project(halfWidth, -halfHeight),
  ];
  if (corners.some(({ x, y, z }) => !Number.isFinite(x) || !Number.isFinite(y) || z < -1 || z > 1)) return null;

  const points = corners.map(({ x, y }) => ({
    x: viewport.left + (x + 1) * viewport.width / 2,
    y: viewport.top + (1 - y) * viewport.height / 2,
  }));
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const visibleWidth = Math.min(window.innerWidth, viewport.right, Math.max(...xs)) - Math.max(0, viewport.left, Math.min(...xs));
  const visibleHeight = Math.min(window.innerHeight, viewport.bottom, Math.max(...ys)) - Math.max(0, viewport.top, Math.min(...ys));
  if (visibleWidth < 8 || visibleHeight < 8) return null;

  const [topLeft, topRight, bottomLeft, bottomRight] = points;
  // Average opposite edges to fit the projected plane to a CSS affine transform.
  return {
    center: { x: (topLeft.x + topRight.x + bottomLeft.x + bottomRight.x) / 4, y: (topLeft.y + topRight.y + bottomLeft.y + bottomRight.y) / 4 },
    horizontal: { x: (topRight.x - topLeft.x + bottomRight.x - bottomLeft.x) / 2, y: (topRight.y - topLeft.y + bottomRight.y - bottomLeft.y) / 2 },
    vertical: { x: (bottomLeft.x - topLeft.x + bottomRight.x - topRight.x) / 2, y: (bottomLeft.y - topLeft.y + bottomRight.y - topRight.y) / 2 },
  };
}
