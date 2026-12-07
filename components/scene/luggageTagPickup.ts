import { Euler, MathUtils, Mesh, Quaternion, Vector3, type Camera, type Group, type Material } from "three";
import { animateValue } from "@/lib/animation";
import { projectLandmarkPlane } from "./landmarkProjection";

export const LUGGAGE_TAG_SIZE: [number, number] = [0.232, 0.306];
export const LUGGAGE_PAPER_SIZE: [number, number] = [0.192, 0.219];
export const LUGGAGE_TAG_TOP = -0.073;
export const LUGGAGE_TAG_CENTER = LUGGAGE_TAG_TOP - LUGGAGE_TAG_SIZE[1] / 2;
export const LUGGAGE_PAPER_CENTER = -0.248;
export const LUGGAGE_FACE_Z = 0.031;

function faceBounds(mesh: Mesh, camera: Camera, canvas: HTMLCanvasElement, size: [number, number]) {
  const anchor = projectLandmarkPlane(mesh, camera, canvas, ...size);
  if (!anchor) return null;
  const { center, horizontal, vertical } = anchor;
  const width = Math.abs(horizontal.x);
  const height = Math.abs(vertical.y);
  return { left: center.x - width / 2, top: center.y - height / 2, width, height };
}

export function createLuggageTagPickup({
  holder, leather, paper, homeRotation, camera, canvas, onRestore,
}: {
  holder: Group;
  leather: Mesh;
  paper: Mesh;
  homeRotation: Quaternion;
  camera: Camera;
  canvas: HTMLCanvasElement;
  onRestore: () => void;
}) {
  if (!holder.parent) return null;
  const backpack = holder.parent;

  const homePosition = holder.position.clone();
  const initialRotation = holder.quaternion.clone();
  const swingRotation = homeRotation.clone().multiply(
    new Quaternion().setFromEuler(new Euler(-0.54, -0.16, 0.08)),
  );
  const motion = { progress: 0, hover: 1 };
  const materials = new Set<Material>();
  holder.traverse((object) => {
    if (object instanceof Mesh && !Array.isArray(object.material)) materials.add(object.material);
  });
  let opacity = 1;
  let held = heldPose();

  function heldPose() {
    camera.updateWorldMatrix(true, false);
    const distance = 0.86;
    const position = backpack.worldToLocal(camera.localToWorld(new Vector3(0, 0, -distance)));
    const rotation = backpack.getWorldQuaternion(new Quaternion()).invert()
      .multiply(camera.getWorldQuaternion(new Quaternion()));
    const [width, height] = LUGGAGE_TAG_SIZE;
    const totalHeight = height - LUGGAGE_TAG_TOP;
    const projection = camera.projectionMatrix.elements;
    const viewportWidth = Math.max(1, canvas.getBoundingClientRect().width);
    const worldWidth = 2 * distance * Math.min(
      Math.min(0.88, 420 / viewportWidth) / projection[0],
      (0.84 * width / totalHeight) / projection[5],
    );
    const scale = worldWidth / (width * backpack.getWorldScale(new Vector3()).x);
    const center = new Vector3(0, -totalHeight / 2, LUGGAGE_FACE_Z);
    position.sub(center.multiplyScalar(scale).applyQuaternion(rotation));
    return { position, rotation, scale };
  }

  function paint() {
    const swing = MathUtils.smoothstep(motion.progress, 0, 0.27);
    const flight = MathUtils.smoothstep(motion.progress, 0.27, 1);
    holder.position.lerpVectors(homePosition, held.position, flight);
    holder.position.y += 0.065 * Math.sin(Math.PI * flight);
    holder.quaternion.copy(homeRotation).slerp(initialRotation, motion.hover)
      .slerp(swingRotation, swing).slerp(held.rotation, flight);
    holder.scale.setScalar(MathUtils.lerp(1, held.scale, flight));
  }

  function fade(amount: number) {
    opacity = amount;
    const transparent = amount < 1;
    materials.forEach((material) => {
      material.opacity = amount;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.depthWrite = !transparent;
        material.needsUpdate = true;
      }
    });
  }

  return {
    move(open: boolean, reducedMotion: boolean, onComplete: () => void) {
      const progress = Number(open);
      const finish = () => {
        if (open) held = heldPose();
        Object.assign(motion, { progress, hover: 0 });
        paint();
        fade(1);
        onComplete();
      };
      if (reducedMotion) {
        const startOpacity = opacity;
        const transition = { progress: 0 };
        const tween = animateValue(transition, {
          progress: 1,
          duration: 0.18,
          ease: "none",
          onUpdate: () => {
            const t = transition.progress;
            if (t < 0.5) {
              fade(MathUtils.lerp(startOpacity, 0, t * 2));
            } else {
              Object.assign(motion, { progress, hover: 0 });
              paint();
              fade(t * 2 - 1);
            }
          },
          onComplete: finish,
        });
        return () => { tween.kill(); };
      }

      fade(1);
      paint();
      const tween = animateValue(motion, {
        progress,
        hover: 0,
        duration: open ? 0.55 : 0.43,
        ease: "power2.inOut",
        onUpdate: paint,
        onComplete: finish,
      });
      return () => { tween.kill(); };
    },
    resize() {
      held = heldPose();
      paint();
    },
    observeViewport(onChange: () => void) {
      const observer = new ResizeObserver(onChange);
      observer.observe(canvas);
      return () => observer.disconnect();
    },
    getFaces() {
      const tag = faceBounds(leather, camera, canvas, LUGGAGE_TAG_SIZE);
      const insert = faceBounds(paper, camera, canvas, LUGGAGE_PAPER_SIZE);
      return tag && insert ? { tag, insert } : null;
    },
    restore() {
      Object.assign(motion, { progress: 0, hover: 1 });
      holder.position.copy(homePosition);
      holder.quaternion.copy(homeRotation);
      holder.scale.setScalar(1);
      fade(1);
      onRestore();
    },
  };
}

export type LuggageTagPickup = NonNullable<ReturnType<typeof createLuggageTagPickup>>;
