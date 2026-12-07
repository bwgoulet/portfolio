"use client";

import { RoundedBox } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BoxGeometry, CanvasTexture, Color, Object3D, SRGBColorSpace, Vector2,
  type Group, type InstancedMesh, type MeshStandardMaterial, type Vector3Tuple,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  createPokerPickup, POKER_CASE_DEPTH as depth, POKER_CASE_WIDTH as width,
  POKER_DEALER_BACK_TEXT, POKER_DEALER_RADIUS, POKER_DEALER_SEGMENTS, POKER_DEALER_THICKNESS,
  POKER_HINGE_HEIGHT, POKER_LID_ANGLE,
  type GalleryPokerPickup,
} from "./galleryPoker";
import { SceneObjectButton } from "./SceneObjectButton";

const RESTING_YAW = Math.PI / 4;
const RESTING_SCALE = 0.8;
const DEALER_POSITION: Vector3Tuple = [0, 0.018, 0.012];
const DEALER_RECESS = [
  new Vector2(POKER_DEALER_RADIUS + 0.005, 0.013),
  new Vector2(POKER_DEALER_RADIUS + 0.005, 0.019),
  new Vector2(POKER_DEALER_RADIUS + 0.0012, 0.019),
  new Vector2(POKER_DEALER_RADIUS + 0.0012, 0.0135),
  new Vector2(0, 0.0135),
];
const LID_Z = -depth / 2;
const CHIP_ROWS = [
  { x: -0.077, color: "#cc454d" },
  { x: -0.05, color: "#4387d1" },
  { x: 0.05, color: "#3d9a66" },
  { x: 0.077, color: "#393e47" },
];
const CHIPS_PER_ROW = 20;
const CHIP_SPACING = 0.0047;
const TRAY_DIVIDERS = [-0.0635, -0.033, 0.033, 0.0635];
const SILVER = "#bec9cb";
const FELT = "#242c2b";

function dealerFace(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#f9f6ea";
    context.fillRect(0, 0, 256, 256);
    context.strokeStyle = "#5f2730";
    context.lineWidth = 5;
    context.beginPath();
    context.arc(128, 128, 109, 0, 2 * Math.PI);
    context.stroke();

    let lines: string[] = [];
    let fontSize = 44;
    const words = text.trim().split(/\s+/);
    for (; fontSize >= 14; fontSize -= 2) {
      context.font = `800 ${fontSize}px system-ui, sans-serif`;
      lines = words.reduce<string[]>((wrapped, word) => {
        const last = wrapped[wrapped.length - 1];
        const joined = last ? `${last} ${word}` : word;
        if (last && context.measureText(joined).width <= 170) wrapped[wrapped.length - 1] = joined;
        else wrapped.push(word);
        return wrapped;
      }, []);
      if (lines.length * fontSize * 1.12 <= 128 && lines.every((line) => context.measureText(line).width <= 170)) break;
    }
    context.fillStyle = "#201c1d";
    context.textAlign = "center";
    context.textBaseline = "middle";
    lines.forEach((line, index) => {
      context.fillText(line, 128, 128 + (index - (lines.length - 1) / 2) * fontSize * 1.12, 170);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function ChipRows() {
  const chips = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = chips.current;
    if (!mesh) return;
    const chip = new Object3D();
    chip.rotation.x = Math.PI / 2;
    CHIP_ROWS.forEach(({ x, color: rowColor }, row) => {
      const color = new Color(rowColor);
      for (let column = 0; column < CHIPS_PER_ROW; column += 1) {
        const index = row * CHIPS_PER_ROW + column;
        chip.position.set(x, 0.021, (column - (CHIPS_PER_ROW - 1) / 2) * CHIP_SPACING);
        chip.updateMatrix();
        mesh.setMatrixAt(index, chip.matrix);
        mesh.setColorAt(index, color);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={chips} args={[undefined, undefined, CHIP_ROWS.length * CHIPS_PER_ROW]}>
      <cylinderGeometry args={[0.01, 0.01, 0.0035, 16]} />
      <meshStandardMaterial roughness={0.7} emissive="#465354" emissiveIntensity={0.12} />
    </instancedMesh>
  );
}

function Trim({ size, position, color = SILVER }: {
  size: Vector3Tuple;
  position: Vector3Tuple;
  color?: string;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.62} />
    </mesh>
  );
}

function caseHitGeometry() {
  const base = new BoxGeometry(width, 0.035, depth + 0.016).translate(0, 0.0175, 0.008);
  const lid = new BoxGeometry(width, 0.01, depth).translate(0, 0, depth / 2)
    .rotateX(POKER_LID_ANGLE).translate(0, POKER_HINGE_HEIGHT, LID_Z);
  const geometry = mergeGeometries([base, lid]);
  base.dispose();
  lid.dispose();
  geometry.computeBoundingBox();
  return geometry;
}

export function CabinPokerCase({ position, interactive, onSelect }: {
  position: Vector3Tuple;
  interactive: boolean;
  onSelect: (pickup: GalleryPokerPickup, trigger: HTMLButtonElement | null) => void;
}) {
  const holder = useRef<Group>(null);
  const dealer = useRef<Group>(null);
  const shell = useRef<MeshStandardMaterial>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const hovering = useRef(false);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const hitGeometry = useMemo(caseHitGeometry, []);
  const faces = useMemo(() => [dealerFace("DEALER"), dealerFace(POKER_DEALER_BACK_TEXT)], []);
  useEffect(() => () => hitGeometry.dispose(), [hitGeometry]);
  useEffect(() => () => faces.forEach((face) => face.dispose()), [faces]);

  const setHover = useCallback((hovered: boolean) => {
    if (hovering.current === hovered) return;
    hovering.current = hovered;
    document.body.style.cursor = hovered ? "pointer" : "auto";
    if (shell.current) shell.current.emissiveIntensity = hovered ? 0.48 : 0.16;
  }, []);
  const registerControl = useCallback((_id: string, control: HTMLButtonElement | null) => {
    trigger.current = control;
  }, []);
  useEffect(() => () => setHover(false), [interactive, setHover]);

  function activate() {
    if (!interactive || !holder.current || !dealer.current || !hitGeometry.boundingBox) return;
    setHover(false);
    const pickup = createPokerPickup(holder.current, dealer.current, hitGeometry.boundingBox, camera, canvas);
    if (pickup) onSelect(pickup, trigger.current);
  }

  return (
    <group position={position} rotation={[0, RESTING_YAW, 0]} scale={RESTING_SCALE}>
      <group ref={holder}>
        <RoundedBox args={[width, 0.012, depth]} radius={0.0035} smoothness={1} position={[0, 0.006, 0]}>
          <meshStandardMaterial ref={shell} color={SILVER} metalness={0.25} roughness={0.46} emissive="#75868b" emissiveIntensity={0.16} />
        </RoundedBox>
        <Trim size={[width - 0.01, 0.004, depth - 0.01]} position={[0, 0.011, 0]} color={FELT} />
        {[-1, 1].map((side) => (
          <group key={side}>
            <Trim size={[0.006, 0.013, depth - 0.005]} position={[side * (width / 2 - 0.004), 0.015, 0]} />
            <Trim size={[width - 0.012, 0.013, 0.005]} position={[0, 0.015, side * (depth / 2 - 0.004)]} />
            <Trim size={[0.019, 0.016, 0.007]} position={[side * 0.073, 0.016, depth / 2]} color="#879497" />
            <Trim size={[0.012, 0.003, 0.002]} position={[side * 0.073, 0.016, depth / 2 + 0.004]} />
            <Trim size={[0.011, 0.009, 0.013]} position={[side * 0.026, 0.009, depth / 2 + 0.005]} color="#596568" />
            <Trim size={[0.023, 0.012, 0.009]} position={[side * 0.064, POKER_HINGE_HEIGHT, LID_Z]} color="#78858a" />
          </group>
        ))}
        <RoundedBox args={[0.061, 0.01, 0.007]} radius={0.003} smoothness={1} position={[0, 0.009, depth / 2 + 0.013]}>
          <meshStandardMaterial color="#465054" roughness={0.62} />
        </RoundedBox>

        <group position={[0, POKER_HINGE_HEIGHT, LID_Z]} rotation={[POKER_LID_ANGLE, 0, 0]}>
          <RoundedBox args={[width, 0.008, depth]} radius={0.0035} smoothness={1} position={[0, 0, depth / 2]}>
            <meshStandardMaterial color={SILVER} metalness={0.23} roughness={0.48} emissive="#75868b" emissiveIntensity={0.16} />
          </RoundedBox>
          <Trim size={[width - 0.015, 0.002, depth - 0.015]} position={[0, -0.004, depth / 2]} color={FELT} />
        </group>

        <ChipRows />
        {TRAY_DIVIDERS.map((x) => (
          <Trim key={x} size={[0.003, 0.007, depth - 0.014]} position={[x, 0.015, 0]} color="#303a39" />
        ))}
        <mesh position={[DEALER_POSITION[0], 0, DEALER_POSITION[2]]}>
          <latheGeometry args={[DEALER_RECESS, POKER_DEALER_SEGMENTS]} />
          <meshStandardMaterial color="#121918" roughness={1} />
        </mesh>
        <group ref={dealer} position={DEALER_POSITION}>
          <mesh>
            <cylinderGeometry args={[POKER_DEALER_RADIUS, POKER_DEALER_RADIUS, POKER_DEALER_THICKNESS, POKER_DEALER_SEGMENTS, 1, true]} />
            <meshStandardMaterial color="#eee7d8" roughness={0.72} />
          </mesh>
          {faces.map((texture, index) => (
            <mesh key={index} position={[0, (index === 0 ? 1 : -1) * POKER_DEALER_THICKNESS / 2, 0]} rotation={[(index === 0 ? -1 : 1) * Math.PI / 2, 0, 0]}>
              <circleGeometry args={[POKER_DEALER_RADIUS, POKER_DEALER_SEGMENTS]} />
              <meshBasicMaterial map={texture} toneMapped={false} />
            </mesh>
          ))}
        </group>

        {interactive && (
          <mesh
            geometry={hitGeometry}
            onPointerOver={(event) => { event.stopPropagation(); setHover(true); }}
            onPointerOut={() => setHover(false)}
            onClick={(event) => { event.stopPropagation(); activate(); }}
          >
            <meshBasicMaterial visible={false} />
          </mesh>
        )}
      </group>
      <SceneObjectButton
        id="poker-case"
        label="Pick up poker case"
        position={[0.085, 0.022, 0.035]}
        enabled={interactive}
        onActivate={activate}
        onRegister={registerControl}
      />
    </group>
  );
}
