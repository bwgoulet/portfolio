import { Euler, MathUtils, Quaternion, Vector3, type Camera, type Group, type Mesh, type Vector3Tuple } from "three";
import { animateValue } from "@/lib/animation";
import { projectLandmarkPlane } from "./landmarkProjection";

export const VHS_SIZE: Vector3Tuple = [0.92, 0.078, 0.5];
export const VHS_LABEL_SIZE: [number, number] = [0.824, 0.325];
export const VHS_LABEL_POSITION: Vector3Tuple = [0, VHS_SIZE[1] / 2 + 0.001, 0.061];
export const VHS_REEL_CENTER_Z = -0.164;
export const VHS_PLAY_SIZE: [number, number] = [0.148, 0.078];
export const VCR_FRONT = -0.8;
export const VCR_SLOT_HEIGHT = 0.108;
export const VHS_REST_YAW = Math.PI + 0.1;
export const VHS_TITLE = "carolina in my mind";
export const VHS_DESCRIPTION = "A short film I created during my last semester of undergrad, capturing what Chapel Hill meant to me";

const insertRotation = new Quaternion().setFromEuler(new Euler(0, Math.PI, 0));
const faceCamera = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0));
const mouth = new Vector3(0, VCR_SLOT_HEIGHT, VCR_FRONT - VHS_SIZE[2] / 2 - 0.028);
const inside = new Vector3(0, VCR_SLOT_HEIGHT, VCR_FRONT + VHS_SIZE[2] / 2 + 0.012);

function bounds(mesh: Mesh, camera: Camera, canvas: HTMLCanvasElement, size: [number, number]) {
  const anchor = projectLandmarkPlane(mesh, camera, canvas, ...size);
  if (!anchor) return null;
  const { center, horizontal, vertical } = anchor;
  const width = Math.abs(horizontal.x);
  const height = Math.abs(vertical.y);
  return { left: center.x - width / 2, top: center.y - height / 2, width, height };
}

export function createVhsPickup(tape: Group, face: Mesh, playControl: Mesh, rest: Vector3Tuple, camera: Camera, canvas: HTMLCanvasElement) {
  if (!tape.parent) return null;
  const mount = tape.parent;
  const home = {
    position: new Vector3(...rest), rotation: new Quaternion().setFromEuler(new Euler(0, VHS_REST_YAW, 0)), scale: 1,
  };
  const aligned = { position: mouth, rotation: insertRotation, scale: 1 };
  const inserted = { ...aligned, position: inside };
  let inSlot = false;

  function heldPose() {
    const distance = 0.76;
    const cameraPosition = camera.localToWorld(new Vector3(0, 0, -distance));
    const rotation = mount.getWorldQuaternion(new Quaternion()).invert()
      .multiply(camera.getWorldQuaternion(new Quaternion())).multiply(faceCamera);
    const [width, thickness, depth] = VHS_SIZE;
    const projection = camera.projectionMatrix.elements;
    const viewportWidth = Math.max(1, canvas.getBoundingClientRect().width);
    const worldWidth = 2 * (distance - 0.01) * Math.min(
      Math.min(0.94, 650 / viewportWidth) / projection[0],
      (0.82 * width / depth) / projection[5],
    );
    const scale = worldWidth / (width * mount.getWorldScale(new Vector3()).x);
    const position = mount.worldToLocal(cameraPosition)
      .sub(new Vector3(0, thickness / 2 + 0.001, 0).multiplyScalar(scale).applyQuaternion(rotation));
    return { position, rotation, scale };
  }

  function setPose(pose: typeof home) {
    tape.position.copy(pose.position);
    tape.quaternion.copy(pose.rotation);
    tape.scale.setScalar(pose.scale);
  }

  function move(to: typeof home, duration: number, rise: number, onComplete: () => void) {
    const from = tape.position.clone();
    const rotation = tape.quaternion.clone();
    const scale = tape.scale.x;
    const motion = { progress: 0 };
    const tween = animateValue(motion, {
      progress: 1,
      duration,
      ease: "power2.inOut",
      onUpdate: () => {
        const t = motion.progress;
        tape.position.lerpVectors(from, to.position, t);
        tape.position.y += rise * Math.sin(Math.PI * t);
        tape.quaternion.slerpQuaternions(rotation, to.rotation, t);
        tape.scale.setScalar(MathUtils.lerp(scale, to.scale, t));
      },
      onComplete: () => {
        setPose(to);
        onComplete();
      },
    });
    return () => { tween.kill(); };
  }

  return {
    lift(reduced: boolean, onHeld: () => void) {
      return move(heldPose(), reduced ? 0.18 : 0.5, reduced ? 0 : 0.24, () => {
        setPose(heldPose());
        onHeld();
      });
    },
    insert(reduced: boolean, onInserted: () => void) {
      const slideIn = () => {
        inSlot = true;
        return move(inserted, reduced ? 0.14 : 0.32, 0, () => {
          tape.visible = false;
          onInserted();
        });
      };
      let stop = inSlot ? slideIn() : move(aligned, reduced ? 0.18 : 0.53, reduced ? 0 : 0.32, () => {
        stop = slideIn();
      });
      return () => stop();
    },
    returnHome(reduced: boolean, onReturned: () => void) {
      tape.visible = true;
      const finish = () => move(home, reduced ? 0.16 : 0.39, reduced ? 0 : 0.14, onReturned);
      let stop = inSlot ? move(aligned, reduced ? 0.14 : 0.27, 0, () => {
        inSlot = false;
        stop = finish();
      }) : finish();
      return () => stop();
    },
    resize() { setPose(heldPose()); },
    observeViewport(onChange: () => void) {
      const observer = new ResizeObserver(onChange);
      observer.observe(canvas);
      return () => observer.disconnect();
    },
    getTargets() {
      const body = bounds(face, camera, canvas, [VHS_SIZE[0], VHS_SIZE[2]]);
      const play = bounds(playControl, camera, canvas, VHS_PLAY_SIZE);
      return body && play ? { body, play } : null;
    },
    restore() {
      setPose(home);
      tape.visible = true;
      inSlot = false;
    },
  };
}

export type GalleryVhsPickup = NonNullable<ReturnType<typeof createVhsPickup>>;
