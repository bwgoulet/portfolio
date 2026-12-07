import { Euler, MathUtils, Quaternion, Vector3, type Box3, type Camera, type Group } from "three";
import { animateValue } from "@/lib/animation";

export const POKER_DEALER_BACK_TEXT = "See you at the table!";
export const POKER_CASE_WIDTH = 0.204;
export const POKER_CASE_DEPTH = 0.112;
export const POKER_LID_ANGLE = -Math.PI * 0.95;
export const POKER_HINGE_HEIGHT = 0.018;
export const POKER_DEALER_RADIUS = 0.023;
export const POKER_DEALER_THICKNESS = 0.006;
export const POKER_DEALER_SEGMENTS = 32;

const HELD_DISTANCE = 0.74;
const HELD_TILT = new Quaternion().setFromEuler(new Euler(Math.PI * 0.42, 0, 0));
const DEALER_REVEAL = new Vector3(0, 0.15, -0.03);

export function createPokerPickup(holder: Group, dealer: Group, bounds: Box3, camera: Camera, canvas: HTMLCanvasElement) {
  if (!holder.parent) return null;
  const mount = holder.parent;

  const home = { position: holder.position.clone(), rotation: holder.quaternion.clone(), scale: holder.scale.x };
  const center = bounds.getCenter(new Vector3());
  const { min, max } = bounds;
  const corners = [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) =>
    [min.z, max.z].map((z) => new Vector3(x, y, z))));
  const dealerHome = dealer.position.clone();
  const dealerMotion = { progress: 0 };

  function heldPose() {
    camera.updateWorldMatrix(true, false);
    const position = mount.worldToLocal(camera.localToWorld(new Vector3(0, 0, -HELD_DISTANCE)));
    const rotation = mount.getWorldQuaternion(new Quaternion()).invert()
      .multiply(camera.getWorldQuaternion(new Quaternion())).multiply(HELD_TILT);
    const projection = camera.projectionMatrix.elements;
    const width = 2 * HELD_DISTANCE * Math.min(0.85 / projection[0], 0.54 / projection[5]);
    const scale = width / (POKER_CASE_WIDTH * mount.getWorldScale(new Vector3()).x);
    position.sub(center.clone().multiplyScalar(scale).applyQuaternion(rotation));
    return { position, rotation, scale };
  }

  function applyPose(pose: typeof home) {
    holder.position.copy(pose.position);
    holder.quaternion.copy(pose.rotation);
    holder.scale.setScalar(pose.scale);
  }

  function paintDealer(progress: number) {
    dealer.position.lerpVectors(dealerHome, DEALER_REVEAL, MathUtils.smoothstep(progress, 0.15, 1));
    dealer.position.y = MathUtils.lerp(dealerHome.y, DEALER_REVEAL.y, progress);
    dealer.rotation.x = Math.PI * MathUtils.smoothstep(progress, 0.16, 0.9);
    dealer.scale.setScalar(1 + 1.15 * MathUtils.smoothstep(progress, 0.28, 1));
  }

  return {
    move(held: boolean, reducedMotion: boolean, onComplete: () => void) {
      const target = held ? heldPose() : home;
      if (reducedMotion) {
        applyPose(target);
        onComplete();
        return;
      }
      const start = { position: holder.position.clone(), rotation: holder.quaternion.clone(), scale: holder.scale.x };
      const motion = { progress: 0 };
      const tween = animateValue(motion, {
        progress: 1,
        duration: held ? 0.44 : 0.36,
        ease: "power2.inOut",
        onUpdate: () => {
          const { progress } = motion;
          holder.position.lerpVectors(start.position, target.position, progress);
          holder.position.y += 0.045 * Math.sin(Math.PI * progress);
          holder.quaternion.slerpQuaternions(start.rotation, target.rotation, progress);
          holder.scale.setScalar(MathUtils.lerp(start.scale, target.scale, progress));
        },
        onComplete: () => {
          applyPose(target);
          onComplete();
        },
      });
      return () => {
  tween.kill();
};
    },
    flip(revealed: boolean, reducedMotion: boolean, onComplete: () => void) {
      const progress = Number(revealed);
      if (reducedMotion) {
        dealerMotion.progress = progress;
        paintDealer(progress);
        onComplete();
        return;
      }
      const tween = animateValue(dealerMotion, {
        progress,
        duration: revealed ? 0.55 : 0.38,
        ease: "power2.inOut",
        onUpdate: () => paintDealer(dealerMotion.progress),
        onComplete,
      });
      return () => {
  tween.kill();
};
    },
    resize() {
      applyPose(heldPose());
    },
    getTargets() {
      const viewport = canvas.getBoundingClientRect();
      if (!canvas.isConnected || !viewport.width || !viewport.height) return null;
      camera.updateWorldMatrix(true, false);
      holder.updateWorldMatrix(true, true);
      function projectBounds(group: Group, points: Vector3[]) {
        const projected = points.map((point) => point.clone().applyMatrix4(group.matrixWorld).project(camera));
        const left = viewport.left + (1 + Math.min(...projected.map(({ x }) => x))) * viewport.width / 2;
        const right = viewport.left + (1 + Math.max(...projected.map(({ x }) => x))) * viewport.width / 2;
        const top = viewport.top + (1 - Math.max(...projected.map(({ y }) => y))) * viewport.height / 2;
        const bottom = viewport.top + (1 - Math.min(...projected.map(({ y }) => y))) * viewport.height / 2;
        return { left, top, width: right - left, height: bottom - top };
      }

      const faceY = (dealer.rotation.x > Math.PI / 2 ? -1 : 1) * POKER_DEALER_THICKNESS / 2;
      const rim = Array.from({ length: POKER_DEALER_SEGMENTS }, (_, index) => {
        const angle = index * 2 * Math.PI / POKER_DEALER_SEGMENTS;
        return new Vector3(POKER_DEALER_RADIUS * Math.cos(angle), faceY, POKER_DEALER_RADIUS * Math.sin(angle));
      });
      const chip = projectBounds(dealer, rim);
      return {
        case: projectBounds(holder, corners),
        chip: { ...chip, left: chip.left + chip.width / 2, top: chip.top + chip.height / 2 },
      };
    },
    restore() {
      applyPose(home);
      dealerMotion.progress = 0;
      paintDealer(0);
    },
  };
}

export type GalleryPokerPickup = NonNullable<ReturnType<typeof createPokerPickup>>;
