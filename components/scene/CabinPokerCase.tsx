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
const BLIND_RADIUS = 0.016;
const BLIND_THICKNESS = 0.003;
const BLIND_FACE_LIFT = 0.0002;
const BLIND_LAYER_HEIGHT = BLIND_THICKNESS + BLIND_FACE_LIFT;
const CHIP_RECESS_FLOOR = 0.0135;
const FIRST_BLIND_Y = CHIP_RECESS_FLOOR + BLIND_THICKNESS / 2;
const DEALER_POSITION: Vector3Tuple = [0, CHIP_RECESS_FLOOR + 2 * BLIND_LAYER_HEIGHT + POKER_DEALER_THICKNESS / 2, 0.012];
const BLIND_CHIPS: { label: string; color: string; position: Vector3Tuple; yaw: number }[] = [
  { label: "BIG BLIND", color: "#b4c9b0", position: [-0.0075, FIRST_BLIND_Y, 0.001], yaw: -0.19 },
  { label: "SMALL BLIND", color: "#dbb47e", position: [0.0075, FIRST_BLIND_Y + BLIND_LAYER_HEIGHT, 0.0025], yaw: 0.15 },
];
const CHIP_RECESS = [
  new Vector2(0.031, 0.013),
  new Vector2(0.031, 0.016),
  new Vector2(0.0296, 0.016),
  new Vector2(0.0296, CHIP_RECESS_FLOOR),
  new Vector2(0, CHIP_RECESS_FLOOR),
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
const BILL_WIDTH = 0.086;
const BILL_DEPTH = 0.044;
const BILL_THICKNESS = 0.0008;
const BILL_LAYERS = [
  { x: 0.0022, z: -0.0015, color: "#d9cfad" },
  { x: -0.002, z: 0.0014, color: "#e7ddbb" },
  { x: 0, z: 0, color: "#f0e9ce" },
];

function wrapCanvasText(context: CanvasRenderingContext2D, text: string, width: number) {
  return text.trim().split(/\s+/).reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1];
    const joined = last ? `${last} ${word}` : word;
    if (last && context.measureText(joined).width <= width) lines[lines.length - 1] = joined;
    else lines.push(word);
    return lines;
  }, []);
}

function chipFace(text: string, paper = "#f9f6ea") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = paper;
    context.fillRect(0, 0, 256, 256);
    context.strokeStyle = "#5f2730";
    context.lineWidth = 5;
    context.beginPath();
    context.arc(128, 128, 109, 0, 2 * Math.PI);
    context.stroke();

    let lines: string[] = [];
    let fontSize = 44;
    for (; fontSize >= 14; fontSize -= 2) {
      context.font = `800 ${fontSize}px system-ui, sans-serif`;
      lines = wrapCanvasText(context, text, 170);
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

function cashBillTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 160;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#f0e9ce";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#dce0c2";
    context.fillRect(8, 8, 304, 144);
    context.strokeStyle = "#526c54";
    context.lineWidth = 2;
    context.strokeRect(8, 8, 304, 144);
    context.lineWidth = 1;
    context.strokeRect(15, 15, 290, 130);
    for (let x = 22; x < 300; x += 12) {
      for (const y of [12, 148]) {
        context.beginPath();
        context.ellipse(x, y, 7, 2, 0, 0, 2 * Math.PI);
        context.stroke();
      }
    }
    for (const x of [76, 214]) {
      for (const y of [67, 74, 81, 88, 95]) {
        context.strokeRect(x, y, 30, 1);
      }
    }

    context.fillStyle = "#a9b58f";
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(160, 80, 39, 53, 0, 0, 2 * Math.PI);
    context.fill();
    context.stroke();
    context.save();
    context.clip();
    context.fillStyle = "#49604a";
    context.beginPath();
    context.moveTo(121, 138);
    context.bezierCurveTo(124, 117, 136, 111, 149, 108);
    context.lineTo(149, 94);
    context.bezierCurveTo(134, 80, 136, 57, 147, 48);
    context.bezierCurveTo(164, 36, 180, 49, 178, 68);
    context.lineTo(187, 80);
    context.lineTo(179, 84);
    context.bezierCurveTo(180, 96, 175, 100, 166, 99);
    context.lineTo(168, 109);
    context.bezierCurveTo(183, 112, 195, 122, 199, 138);
    context.closePath();
    context.fill();
    context.restore();

    context.fillStyle = "#3f5945";
    context.font = "bold 28px Georgia, serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (const x of [36, 284]) {
      for (const y of [33, 128]) context.fillText("20", x, y);
    }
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

function ClippedCash() {
  const texture = useMemo(cashBillTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const stackThickness = BILL_THICKNESS * BILL_LAYERS.length;

  return (
    <group position={[-0.047, -0.005, 0.061]} rotation={[0, -0.13, 0]}>
      {BILL_LAYERS.map(({ x, z, color }, index) => (
        <Trim
          key={color}
          size={[BILL_WIDTH, BILL_THICKNESS, BILL_DEPTH]}
          position={[x, -(index + 0.5) * BILL_THICKNESS, z]}
          color={color}
        />
      ))}
      <mesh position={[0, -stackThickness - 0.0001, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[BILL_WIDTH, BILL_DEPTH]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <group position={[0.006, 0, BILL_DEPTH / 2 + 0.0016]}>
        {[-stackThickness - 0.0006, 0.0006].map((y) => (
          <mesh key={y} position={[0, y, -0.0026]}>
            <boxGeometry args={[0.021, 0.0012, 0.0088]} />
            <meshStandardMaterial color="#b5bdbe" metalness={0.45} roughness={0.36} />
          </mesh>
        ))}
        <mesh position={[0, -stackThickness / 2, 0.0011]}>
          <boxGeometry args={[0.021, stackThickness + 0.0024, 0.002]} />
          <meshStandardMaterial color="#b5bdbe" metalness={0.45} roughness={0.36} />
        </mesh>
        <Trim size={[0.016, 0.0003, 0.0015]} position={[0, -stackThickness - 0.0013, -0.002]} color="#626b6c" />
      </group>
    </group>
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
  const faces = useMemo(() => [chipFace("DEALER"), chipFace(POKER_DEALER_BACK_TEXT)], []);
  const blindFaces = useMemo(() => BLIND_CHIPS.map(({ label, color }) => chipFace(label, color)), []);
  useEffect(() => () => hitGeometry.dispose(), [hitGeometry]);
  useEffect(() => () => {
    [...faces, ...blindFaces].forEach((texture) => texture.dispose());
  }, [blindFaces, faces]);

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
          <ClippedCash />
        </group>

        <ChipRows />
        {TRAY_DIVIDERS.map((x) => (
          <Trim key={x} size={[0.003, 0.007, depth - 0.014]} position={[x, 0.015, 0]} color="#303a39" />
        ))}
        <mesh position={[DEALER_POSITION[0], 0, DEALER_POSITION[2]]}>
          <latheGeometry args={[CHIP_RECESS, POKER_DEALER_SEGMENTS]} />
          <meshStandardMaterial color="#121918" roughness={1} />
        </mesh>
        {BLIND_CHIPS.map(({ label, color, position, yaw }, index) => (
          <group key={label} position={position} rotation={[0, yaw, 0]}>
            <mesh>
              <cylinderGeometry args={[BLIND_RADIUS, BLIND_RADIUS, BLIND_THICKNESS, POKER_DEALER_SEGMENTS]} />
              <meshStandardMaterial color={color} roughness={0.76} />
            </mesh>
            <mesh position={[0, BLIND_THICKNESS / 2 + BLIND_FACE_LIFT, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[BLIND_RADIUS, POKER_DEALER_SEGMENTS]} />
              <meshBasicMaterial map={blindFaces[index]} toneMapped={false} />
            </mesh>
          </group>
        ))}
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
