import {
  CanvasTexture, Euler, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3,
  type Group,
} from "three";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";

const SHELL_MATERIAL = "Negro.001";
const FACE_UP = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const INSTRUCTION_LINES = ["Press A to watch", "one of my SSBM", "combo videos"];

function addInstructionDecal(holder: Group, shell: Mesh) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return;

  context.fillStyle = "#dedad2";
  context.font = "700 52px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  INSTRUCTION_LINES.forEach((line, index) => {
    context.fillText(line, 256, 64 + 64 * index, 476);
  });

  holder.updateWorldMatrix(true, true);
  // The controller's front faces local +Y. Its center panel lies above Start along -Z.
  const center = holder.localToWorld(new Vector3(0, 0.66, -1.28));
  const rotation = holder.getWorldQuaternion(new Quaternion()).multiply(FACE_UP);
  const size = new Vector3(1.6, 0.8, 0.25).multiplyScalar(holder.getWorldScale(new Vector3()).x);
  const geometry = new DecalGeometry(shell, center, new Euler().setFromQuaternion(rotation), size);
  geometry.applyMatrix4(holder.matrixWorld.clone().invert());

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -1,
    toneMapped: false,
  });
  const decal = new Mesh(geometry, material);
  decal.raycast = () => {};
  holder.add(decal);

  return () => {
    holder.remove(decal);
    geometry.dispose();
    material.dispose();
    texture.dispose();
  };
}

export function applyHeldControllerAppearance(holder: Group, model: Group) {
  const parts: { mesh: Mesh; original: MeshStandardMaterial; held: MeshStandardMaterial }[] = [];
  model.traverse((child) => {
    if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial)) return;

    const original = child.material;
    const held = original.clone();
    if (original.name === SHELL_MATERIAL) held.color.set("#292a30");
    held.metalness = 0.12;
    held.roughness = 0.46;
    held.emissive.copy(held.color);
    held.emissiveIntensity = 0.2;
    child.material = held;
    parts.push({ mesh: child, original, held });
  });
  const shell = parts.find(({ original }) => original.name === SHELL_MATERIAL)?.mesh;
  const removeDecal = shell && addInstructionDecal(holder, shell);

  return () => {
    removeDecal?.();
    parts.forEach(({ mesh, original, held }) => {
      mesh.material = original;
      held.dispose();
    });
  };
}
