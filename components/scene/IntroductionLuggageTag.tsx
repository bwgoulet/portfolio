"use client";

import { RoundedBox } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, Euler, Quaternion, SRGBColorSpace, type Group, type Mesh, type Vector3Tuple } from "three";
import { ISLAND_GROUND_INTERACTION_MIN_Y } from "@/config/sceneConfig";
import { animateValue } from "@/lib/animation";
import {
  createLuggageTagPickup, LUGGAGE_FACE_Z, LUGGAGE_PAPER_CENTER, LUGGAGE_PAPER_SIZE,
  LUGGAGE_TAG_CENTER, LUGGAGE_TAG_SIZE, type LuggageTagPickup,
} from "./luggageTagPickup";
import { LANDMARK_CLICK_SLOP } from "./landmarkPointer";
import { SceneObjectButton } from "./SceneObjectButton";

const ATTACHMENT: Vector3Tuple = [0.162, 0.55, 0.35];
const REST_ANGLES: Vector3Tuple = [-0.058, -0.19, 0.11];
const REST_ROTATION = new Quaternion().setFromEuler(new Euler(...REST_ANGLES));
const HOVER_ROTATION = REST_ROTATION.clone().multiply(new Quaternion().setFromEuler(new Euler(-0.14, 0, 0.035)));
const LEATHER = "#523623";
const BRASS = "#b78c56";

function printName() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 292;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#f1e1bd";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#382619";
    context.font = "700 32px Georgia, serif";
    context.fillText("Ben Goulet", 23, 67);
    context.fillStyle = "#9f7e5066";
    context.fillRect(23, 91, 210, 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const ignoreRaycast = () => {};

export function IntroductionLuggageTag({ enabled, showControl, reducedMotion, onSelect, onRegister, onHoverBag }: {
  enabled: boolean;
  showControl: boolean;
  reducedMotion: boolean;
  onSelect: (pickup: LuggageTagPickup) => void;
  onRegister: (id: string, control: HTMLButtonElement | null) => void;
  onHoverBag: (hovered: boolean) => void;
}) {
  const holder = useRef<Group>(null);
  const leather = useRef<Mesh>(null);
  const paper = useRef<Mesh>(null);
  const lifted = useRef(false);
  const hoverTween = useRef<ReturnType<typeof animateValue> | null>(null);
  const [pointerOver, setPointerOver] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const texture = useMemo(printName, []);
  useEffect(() => () => texture.dispose(), [texture]);

  useLayoutEffect(() => {
    const tag = holder.current;
    if (!tag || lifted.current) return;
    if (!enabled || reducedMotion) {
      tag.quaternion.copy(REST_ROTATION);
      return;
    }
    const start = tag.quaternion.clone();
    const target = pointerOver || keyboardFocus ? HOVER_ROTATION : REST_ROTATION;
    const motion = { progress: 0 };
    const tween = animateValue(motion, {
      progress: 1,
      duration: 0.18,
      ease: "power2.out",
      onUpdate: () => {
        tag.quaternion.slerpQuaternions(start, target, motion.progress);
      },
    });
    hoverTween.current = tween;
    return () => { tween.kill(); };
  }, [enabled, keyboardFocus, pointerOver, reducedMotion]);

  function activate() {
    if (!enabled || lifted.current || !holder.current || !leather.current || !paper.current) return;
    const pickup = createLuggageTagPickup({
      holder: holder.current, leather: leather.current, paper: paper.current,
      homeRotation: REST_ROTATION, camera, canvas, onRestore: () => { lifted.current = false; },
    });
    if (!pickup) return;
    lifted.current = true;
    hoverTween.current?.kill();
    setPointerOver(false);
    document.body.style.cursor = "auto";
    onSelect(pickup);
  }

  function hover(event: ThreeEvent<PointerEvent>) {
    if (event.point.y < ISLAND_GROUND_INTERACTION_MIN_Y) return;
    event.stopPropagation();
    onHoverBag(false);
    document.body.style.cursor = "pointer";
    setPointerOver(true);
  }

  return (
    <group position={ATTACHMENT}>
      <mesh position={[0, 0.002, -0.005]} raycast={ignoreRaycast}>
        <boxGeometry args={[0.041, 0.028, 0.024]} />
        <meshStandardMaterial color="#8e6b47" metalness={0.27} roughness={0.65} />
      </mesh>
      <group ref={holder} rotation={REST_ANGLES}>
        <RoundedBox
          ref={leather}
          args={[...LUGGAGE_TAG_SIZE, 0.016]}
          radius={0.008}
          smoothness={1}
          position={[0, LUGGAGE_TAG_CENTER, LUGGAGE_FACE_Z - 0.008]}
          raycast={ignoreRaycast}
        >
          <meshStandardMaterial color={LEATHER} roughness={0.86} />
        </RoundedBox>
        <mesh ref={paper} position={[0, LUGGAGE_PAPER_CENTER, LUGGAGE_FACE_Z + 0.001]} raycast={ignoreRaycast}>
          <planeGeometry args={LUGGAGE_PAPER_SIZE} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
        <mesh position={[0, -0.049, 0.023]} rotation={[-0.22, 0, 0]} raycast={ignoreRaycast}>
          <boxGeometry args={[0.029, 0.104, 0.012]} />
          <meshStandardMaterial color="#684730" roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.101, LUGGAGE_FACE_Z + 0.002]} raycast={ignoreRaycast}>
          <torusGeometry args={[0.011, 0.0028, 6, 16]} />
          <meshStandardMaterial color={BRASS} metalness={0.45} roughness={0.48} />
        </mesh>
      </group>
      <group rotation={REST_ANGLES}>
        <mesh
          position={[0, LUGGAGE_TAG_CENTER, 0.06]}
          onPointerMove={enabled ? hover : undefined}
          onPointerLeave={enabled ? () => {
            setPointerOver(false);
            document.body.style.cursor = "auto";
          } : undefined}
          onClick={enabled ? (event) => {
            if (event.point.y < ISLAND_GROUND_INTERACTION_MIN_Y) return;
            event.stopPropagation();
            if (event.delta <= LANDMARK_CLICK_SLOP) activate();
          } : undefined}
        >
          <boxGeometry args={[...LUGGAGE_TAG_SIZE, 0.082]} />
          <meshBasicMaterial visible={false} />
        </mesh>
        {showControl && (
          <SceneObjectButton
            id="resume"
            label="Résumé & contact"
            position={[0, LUGGAGE_TAG_CENTER, LUGGAGE_FACE_Z + 0.006]}
            enabled={enabled}
            onActivate={activate}
            onRegister={onRegister}
            onFocusChange={setKeyboardFocus}
          />
        )}
      </group>
    </group>
  );
}
