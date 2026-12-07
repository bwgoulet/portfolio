import { Euler, Quaternion, Vector3, type Camera, type Group, type Mesh, type Vector3Tuple } from "three";
import { animateValue } from "@/lib/animation";
import { applyHeldControllerAppearance } from "./galleryControllerAppearance";
import { addControllerMoldings } from "./galleryControllerMoldings";
import type { GalleryControllerPickup } from "./galleryPresentation";

const HELD_DISTANCE = 0.78;
const FACE_CAMERA = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0));

export function createControllerPickup(
  holder: Group, homePosition: Vector3Tuple, homeScale: number,
  model: { scene: Group; size: Vector3; button: Mesh | undefined },
  camera: Camera, canvas: HTMLCanvasElement,
): GalleryControllerPickup | null {
  const mount = holder.parent;
  const { scene, size: { x: modelWidth }, button } = model;
  if (!mount || modelWidth <= 0) return null;

  const home = { position: new Vector3(...homePosition), rotation: holder.quaternion.clone(), scale: homeScale };
  const buttonHome = button?.position.clone();
  let restoreAppearance: (() => void) | undefined;
  let removeMoldings: (() => void) | undefined;

  function heldPose() {
    if (!mount) return home;
    camera.updateWorldMatrix(true, false);
    const position = mount.worldToLocal(camera.localToWorld(new Vector3(0, 0, -HELD_DISTANCE)));
    const rotation = mount.getWorldQuaternion(new Quaternion()).invert()
      .multiply(camera.getWorldQuaternion(new Quaternion())).multiply(FACE_CAMERA);
    const [widthFactor, heightFactor] = [camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]];
    const heldWidth = 2 * HELD_DISTANCE * Math.min(0.68 / widthFactor, 0.43 / heightFactor);
    const scale = heldWidth / (modelWidth * mount.getWorldScale(new Vector3()).x);
    return { position, rotation, scale };
  }

  function resize() {
    const pose = heldPose();
    holder.position.copy(pose.position);
    holder.quaternion.copy(pose.rotation);
    holder.scale.setScalar(pose.scale);
  }

  function restore() {
    restoreAppearance?.();
    restoreAppearance = undefined;
    removeMoldings?.();
    removeMoldings = undefined;
    holder.position.copy(home.position);
    holder.quaternion.copy(home.rotation);
    holder.scale.setScalar(home.scale);
    if (button && buttonHome) button.position.copy(buttonHome);
  }

  return {
    move(held, reducedMotion, onComplete) {
      if (held) removeMoldings ??= addControllerMoldings(holder, scene);
      const start = { position: holder.position.clone(), rotation: holder.quaternion.clone(), scale: holder.scale.x };
      const target = held ? heldPose() : home;
      const motion = { progress: 0 };
      const paint = (progress: number) => {
        holder.position.lerpVectors(start.position, target.position, progress);
        holder.position.y += 0.048 * Math.sin(progress * Math.PI);
        holder.quaternion.slerpQuaternions(start.rotation, target.rotation, progress);
        holder.scale.setScalar(start.scale + (target.scale - start.scale) * progress);
      };
      const finish = () => {
        if (held) {
          resize();
          restoreAppearance ??= applyHeldControllerAppearance(holder, scene);
        } else {
          restore();
        }
        onComplete();
      };
      if (reducedMotion) {
        finish();
        return () => {};
      }
      const tween = animateValue(motion, {
        progress: 1,
        duration: held ? 0.4 : 0.32,
        ease: "power2.inOut",
        onUpdate: () => paint(motion.progress),
        onComplete: finish,
      });
      return () => tween.kill();
    },
    resize,
    observeViewport(onChange: () => void) {
      const observer = new ResizeObserver(onChange);
      observer.observe(canvas);
      return () => observer.disconnect();
    },
    getButtonTarget() {
      if (!button?.parent || !buttonHome || !canvas.isConnected) return null;
      const positions = button.geometry.getAttribute("position");
      if (!positions?.count) return null;
      const viewport = canvas.getBoundingClientRect();
      if (!viewport.width || !viewport.height) return null;
      button.updateWorldMatrix(true, false);
      camera.updateWorldMatrix(true, false);
      // Project the unpressed button even if a resize occurs during its press animation.
      const matrix = button.matrixWorld.clone().setPosition(button.parent.localToWorld(buttonHome.clone()));
      const point = new Vector3();
      let left = Infinity;
      let right = -Infinity;
      let top = -Infinity;
      let bottom = Infinity;
      for (let index = 0; index < positions.count; index += 1) {
        point.fromBufferAttribute(positions, index).applyMatrix4(matrix).project(camera);
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
        top = Math.max(top, point.y);
        bottom = Math.min(bottom, point.y);
      }
      return {
        x: viewport.left + (2 + left + right) * viewport.width / 4,
        y: viewport.top + (2 - top - bottom) * viewport.height / 4,
        width: (right - left) * viewport.width / 2,
        height: (top - bottom) * viewport.height / 2,
      };
    },
    press(onComplete) {
      if (!button?.parent || !buttonHome) {
        const frame = window.requestAnimationFrame(onComplete);
        return () => window.cancelAnimationFrame(frame);
      }
      const parent = button.parent;
      const direction = new Vector3(0, -1, 0).applyQuaternion(holder.getWorldQuaternion(new Quaternion()));
      const world = parent.localToWorld(buttonHome.clone());
      world.addScaledVector(direction, 0.09 * holder.getWorldScale(new Vector3()).x);
      const pressed = parent.worldToLocal(world);
      const tween = animateValue(button.position, {
        x: pressed.x, y: pressed.y, z: pressed.z,
        duration: 0.075,
        repeat: 1,
        yoyo: true,
        ease: "sine.inOut",
        onComplete,
      });
      return () => {
        tween.kill();
        button.position.copy(buttonHome);
      };
    },
    restore,
  };
}
