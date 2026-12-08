import { MathUtils, Quaternion, Vector3, type Camera, type Mesh } from "three";
import { TRAIL_MARKER_DIAMETER } from "./projectTrailMarker";

export type ProjectMarkerView = {
  position: Vector3;
  rotation: Quaternion;
  diameter: number;
  focalX: number;
  focalY: number;
  screenX: number;
  screenY: number;
};

export function captureProjectMarkerView(face: Mesh, camera: Camera, canvas: HTMLCanvasElement): ProjectMarkerView | null {
  const bounds = canvas.getBoundingClientRect();
  if (!face.parent || !canvas.isConnected || !bounds.width || !bounds.height) return null;

  camera.updateWorldMatrix(true, false);
  const position = face.getWorldPosition(new Vector3()).applyMatrix4(camera.matrixWorldInverse);
  if (position.z >= 0) return null;

  return {
    position,
    rotation: camera.getWorldQuaternion(new Quaternion()).invert().multiply(face.getWorldQuaternion(new Quaternion())),
    diameter: TRAIL_MARKER_DIAMETER * face.getWorldScale(new Vector3()).x,
    focalX: camera.projectionMatrix.elements[0] * bounds.width / 2,
    focalY: camera.projectionMatrix.elements[5] * bounds.height / 2,
    screenX: bounds.left + bounds.width / 2,
    screenY: bounds.top + bounds.height / 2,
  };
}

export function projectMarkerTransform(view: ProjectMarkerView, bounds: DOMRect, progress: number) {
  const { focalX, focalY, diameter } = view;
  const xOffset = view.screenX - bounds.left - bounds.width / 2;
  const yOffset = view.screenY - bounds.top - bounds.height / 2;
  const distance = diameter * focalY / bounds.width;
  const held = new Vector3(-xOffset * distance / focalX, yOffset * distance / focalY, -distance);
  const travel = MathUtils.smoothstep(progress, 0.12, 1);
  const position = new Vector3().lerpVectors(view.position, held, travel);
  // As with the dealer chip, lift clear of the surface before turning.
  position.y += 0.052 * Math.sin(Math.PI * progress);
  const rotation = new Quaternion().slerpQuaternions(view.rotation, new Quaternion(), travel);
  const scale = diameter / bounds.width;
  const x = new Vector3(scale, 0, 0).applyQuaternion(rotation);
  const y = new Vector3(0, -scale, 0).applyQuaternion(rotation);
  const z = new Vector3(0, 0, scale).applyQuaternion(rotation);
  // Map the CSS disc's centered coordinates through the scene camera, including depth.
  const coefficients = [x, y, z, position].flatMap((point) => [
    focalX * point.x - xOffset * point.z,
    -focalY * point.y - yOffset * point.z,
    point.z,
    -point.z,
  ]);
  return `matrix3d(${coefficients.join(",")})`;
}
