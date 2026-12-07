"use client";

import { RoundedBox } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh, type MeshBasicMaterial, type Vector3, type Vector3Tuple } from "three";
import { animateValue } from "@/lib/animation";
import { GALLERY_CRT_ID } from "./galleryPresentation";
import {
  createVhsPickup, VCR_FRONT, VCR_SLOT_HEIGHT, VHS_DESCRIPTION, VHS_LABEL_POSITION, VHS_LABEL_SIZE,
  VHS_PLAY_SIZE, VHS_REEL_CENTER_Z, VHS_REST_YAW, VHS_SIZE, VHS_TITLE, type GalleryVhsPickup,
} from "./galleryVhs";
import { LANDMARK_CLICK_SLOP } from "./landmarkPointer";
import { SceneObjectButton } from "./SceneObjectButton";

const REST: Vector3Tuple = [-0.17, VHS_SIZE[1] / 2, -1.2];
const DECK_WIDTH = 1.28;
const DECK_HEIGHT = 0.205;
const DECK_DEPTH = 0.7;
const SLOT_WIDTH = 1.02;
const SLOT_HEIGHT = 0.116;
const DECK_CENTER_Z = VCR_FRONT + DECK_DEPTH / 2;
const SLOT_BOTTOM = VCR_SLOT_HEIGHT - SLOT_HEIGHT / 2;
const SLOT_TOP = VCR_SLOT_HEIGHT + SLOT_HEIGHT / 2;
const SLOT_WALL = (DECK_WIDTH - SLOT_WIDTH) / 2;

function printLabel() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 252;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#e2cba1";
    context.fillRect(0, 0, 640, 252);
    context.fillStyle = "#7b332b";
    context.fillRect(0, 0, 640, 14);
    for (let i = 0; i < 260; i++) {
      context.fillStyle = i % 2 ? "#80562e28" : "#fff5d550";
      context.fillRect((i * 157) % 640, (i * 179) % 252, 2 + i % 11, 1 + i % 3);
    }
    context.fillStyle = "#38231c";
    context.font = "bold 46px Georgia";
    context.fillText(VHS_TITLE, 32, 88);
    context.font = "24px Georgia";
    const words = VHS_DESCRIPTION.split(" ");
    let line = "";
    let y = 135;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (context.measureText(next).width > 568) {
        context.fillText(line, 32, y);
        line = word;
        y += 30;
      } else {
        line = next;
      }
    }
    context.fillText(line, 32, y);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function CabinVhsDeck({ interactive, reducedMotion, crtSize, onSelect }: {
  interactive: boolean;
  reducedMotion: boolean;
  crtSize: Vector3;
  onSelect: (pickup: GalleryVhsPickup, control: HTMLButtonElement | null) => void;
}) {
  const tape = useRef<Group>(null);
  const face = useRef<Mesh>(null);
  const playControl = useRef<Mesh>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const control = useRef<HTMLButtonElement | null>(null);
  const over = useRef(false);
  const focused = useRef(false);
  const hovering = useRef(false);
  const moving = useRef<ReturnType<typeof animateValue> | null>(null);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const texture = useMemo(printLabel, []);
  const register = useCallback((_: string, button: HTMLButtonElement | null) => { control.current = button; }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => () => { moving.current?.kill(); }, []);

  useLayoutEffect(() => {
    if (!interactive && (hovering.current || moving.current)) {
      moving.current?.kill();
      moving.current = null;
      tape.current?.position.set(...REST);
      tape.current?.scale.setScalar(1);
      clearHover();
    }
  }, [interactive]);

  function updateHover() {
    const holder = tape.current;
    const hover = interactive && (over.current || focused.current);
    if (!holder || hovering.current === hover || !interactive) return;
    hovering.current = hover;
    ink.current?.color.set(hover ? "#fff1c7" : "#ffffff");
    moving.current?.kill();
    if (reducedMotion) {
      holder.position.y = REST[1];
      holder.scale.setScalar(1);
      return;
    }
    const pose = { y: holder.position.y, scale: holder.scale.x };
    moving.current = animateValue(pose, {
      y: REST[1] + (hover ? 0.052 : 0),
      scale: hover ? 1.06 : 1,
      duration: 0.16,
      ease: "power2.out",
      onUpdate: () => { holder.position.y = pose.y; holder.scale.setScalar(pose.scale); },
    });
  }

  function activate() {
    if (!interactive || !tape.current || !face.current || !playControl.current) return;
    const pickup = createVhsPickup(tape.current, face.current, playControl.current, REST, camera, canvas);
    if (!pickup) return;
    moving.current?.kill();
    moving.current = null;
    clearHover();
    onSelect(pickup, control.current);
  }

  function clearHover() {
    over.current = false;
    focused.current = false;
    hovering.current = false;
    ink.current?.color.set("#ffffff");
    document.body.style.cursor = "auto";
  }

  function onPointerEnter(event: ThreeEvent<PointerEvent>) {
    if (!interactive) return;
    event.stopPropagation();
    over.current = true;
    document.body.style.cursor = "pointer";
    updateHover();
  }

  function onPointerLeave(event: ThreeEvent<PointerEvent>) {
    if (event.intersections.some((hit) => hit.eventObject === event.eventObject) || !over.current) return;
    over.current = false;
    document.body.style.cursor = "auto";
    updateHover();
  }

  return (
    <>
      {[
        { size: [DECK_WIDTH, SLOT_BOTTOM, DECK_DEPTH], position: [0, SLOT_BOTTOM / 2, DECK_CENTER_Z] },
        { size: [DECK_WIDTH, DECK_HEIGHT - SLOT_TOP, DECK_DEPTH], position: [0, (SLOT_TOP + DECK_HEIGHT) / 2, DECK_CENTER_Z] },
        ...[-1, 1].map((side) => ({
          size: [SLOT_WALL, SLOT_HEIGHT, DECK_DEPTH], position: [side * (SLOT_WIDTH + SLOT_WALL) / 2, VCR_SLOT_HEIGHT, DECK_CENTER_Z],
        })),
      ].map(({ size, position }, index) => (
        <mesh key={index} position={position as Vector3Tuple}>
          <boxGeometry args={size as Vector3Tuple} />
          <meshStandardMaterial color="#45454a" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, VCR_SLOT_HEIGHT, VCR_FRONT + 0.595]}>
        <boxGeometry args={[SLOT_WIDTH, SLOT_HEIGHT, 0.055]} />
        <meshBasicMaterial color="#101012" />
      </mesh>
      <mesh position={[0, SLOT_BOTTOM + 0.001, VCR_FRONT + 0.3]}>
        <boxGeometry args={[SLOT_WIDTH, 0.002, 0.59]} />
        <meshStandardMaterial color="#17171b" roughness={1} />
      </mesh>
      <mesh position={[0, SLOT_BOTTOM / 2, VCR_FRONT - 0.002]}>
        <boxGeometry args={[1.21, 0.02, 0.006]} />
        <meshStandardMaterial color="#63616a" roughness={0.7} />
      </mesh>
      <mesh position={[-0.571, VCR_SLOT_HEIGHT, VCR_FRONT - 0.003]}>
        <boxGeometry args={[0.032, 0.017, 0.008]} />
        <meshBasicMaterial color="#ad783a" />
      </mesh>

      <group ref={tape} position={REST} rotation={[0, VHS_REST_YAW, 0]}>
        <RoundedBox args={VHS_SIZE} radius={0.017} smoothness={1}>
          <meshStandardMaterial color="#252429" roughness={0.83} />
        </RoundedBox>
        <mesh ref={face} visible={false} position={[0, VHS_LABEL_POSITION[1], 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[VHS_SIZE[0], VHS_SIZE[2]]} />
        </mesh>
        <mesh position={VHS_LABEL_POSITION} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={VHS_LABEL_SIZE} />
          <meshBasicMaterial ref={ink} map={texture} toneMapped={false} />
        </mesh>
        <group position={[0, VHS_SIZE[1] / 2, VHS_REEL_CENTER_Z]}>
          <mesh ref={playControl} position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={VHS_PLAY_SIZE} />
            <meshBasicMaterial color="#6a6669" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[VHS_PLAY_SIZE[0] - 0.012, VHS_PLAY_SIZE[1] - 0.011]} />
            <meshBasicMaterial color="#161419" toneMapped={false} />
          </mesh>
          <mesh position={[0.002, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.024, 3]} />
            <meshBasicMaterial color="#f3dfba" toneMapped={false} />
          </mesh>
        </group>
        {[-0.226, 0.226].map((x) => (
          <group key={x} position={[x, VHS_SIZE[1] / 2, VHS_REEL_CENTER_Z]}>
            <mesh position={[0, 0.0007, 0]}>
              <boxGeometry args={[0.24, 0.002, 0.103]} />
              <meshBasicMaterial color="#0f0f13" />
            </mesh>
            <mesh position={[0, 0.002, 0]}>
              <cylinderGeometry args={[0.043, 0.043, 0.002, 16]} />
              <meshBasicMaterial color="#746b61" />
            </mesh>
            <mesh position={[0, 0.003, 0]}>
              <cylinderGeometry args={[0.021, 0.021, 0.002, 8]} />
              <meshBasicMaterial color="#26252a" />
            </mesh>
            <mesh position={[0, 0.002, -0.037]}>
              <boxGeometry args={[0.22, 0.002, 0.008]} />
              <meshBasicMaterial color="#696667" />
            </mesh>
          </group>
        ))}
      </group>

      {interactive && (
        <group onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave} onClick={(event) => {
          event.stopPropagation();
          if (event.delta <= LANDMARK_CLICK_SLOP) activate();
        }}>
          <mesh position={[0, crtSize.y / 2 + 0.1, 0]}>
            <boxGeometry args={[crtSize.x + 0.1, crtSize.y - 0.15, crtSize.z + 0.1]} />
            <meshBasicMaterial visible={false} />
          </mesh>
          <mesh position={[0, DECK_HEIGHT / 2, DECK_CENTER_Z]}>
            <boxGeometry args={[DECK_WIDTH, DECK_HEIGHT, DECK_DEPTH]} />
            <meshBasicMaterial visible={false} />
          </mesh>
          <mesh position={REST} rotation={[0, VHS_REST_YAW, 0]}>
            <boxGeometry args={[VHS_SIZE[0] + 0.055, 0.2, VHS_SIZE[2] + 0.035]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </group>
      )}
      <SceneObjectButton
        id={GALLERY_CRT_ID}
        label={`Pick up ${VHS_TITLE} VHS`}
        position={REST}
        enabled={interactive}
        onActivate={activate}
        onRegister={register}
        onFocusChange={(focus) => { focused.current = focus; updateHover(); }}
      />
    </>
  );
}
