'use client';

import { memo, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { Text } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Group } from 'three';
import { PALETTE, SCENE_ANCHORS } from '@/config/sceneConfig';
import { VISUAL_TOKENS } from '@/config/visualTokens';

const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? 'pointer' : 'auto';
};

type CabinProps = {
  interactiveEnabled: boolean;
  hovered: boolean;
  isDoorOpen: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
  onDoorOpenStart?: () => void;
  onDoorOpenComplete?: () => void;
  cabinRef: RefObject<Group | null>;
};

export const Cabin = memo(function Cabin({
  interactiveEnabled,
  hovered,
  isDoorOpen,
  onHoverChange,
  onClick,
  onDoorOpenStart,
  onDoorOpenComplete,
  cabinRef
}: CabinProps) {
  const { cabin } = VISUAL_TOKENS.scene;
  const engravingPosition: [number, number, number] = [0, 0.93, 0.67];
  const doorPivotRef = useRef<Group>(null);
  const hasNotifiedDoorStartRef = useRef(false);
  const hasNotifiedDoorCompleteRef = useRef(false);
  const DOOR_OPEN_ANGLE = -Math.PI * 0.52;

  useEffect(() => {
    if (!isDoorOpen) {
      hasNotifiedDoorStartRef.current = false;
      hasNotifiedDoorCompleteRef.current = false;
      return;
    }
    if (!hasNotifiedDoorStartRef.current) {
      hasNotifiedDoorStartRef.current = true;
      onDoorOpenStart?.();
    }
  }, [isDoorOpen, onDoorOpenStart]);

  useFrame((_, delta) => {
    const doorPivot = doorPivotRef.current;
    if (!doorPivot) return;

    const target = isDoorOpen ? DOOR_OPEN_ANGLE : 0;
    const rotationDelta = (target - doorPivot.rotation.y) * Math.min(1, delta * 8);
    doorPivot.rotation.y += rotationDelta;

    if (!isDoorOpen) return;
    if (hasNotifiedDoorCompleteRef.current) return;
    if (Math.abs(doorPivot.rotation.y - DOOR_OPEN_ANGLE) > 0.02) return;

    hasNotifiedDoorCompleteRef.current = true;
    onDoorOpenComplete?.();
  });

  const handleHoverStart = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (interactiveEnabled) {
      onHoverChange(true);
      setInteractiveCursor(true);
    }
  };

  const handleHoverEnd = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHoverChange(false);
    setInteractiveCursor(false);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (interactiveEnabled) onClick();
  };

  return (
    <group ref={cabinRef} position={SCENE_ANCHORS.cabin} rotation={[0, -0.46, 0]} scale={1.28}>
      <mesh position={[0, 0.11, 0.03]} castShadow receiveShadow>
        <cylinderGeometry args={[0.94, 1.02, 0.2, 6]} />
        <meshStandardMaterial color={cabin.base} flatShading />
      </mesh>
      <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.35, 0.92, 1.1]} />
        <meshStandardMaterial color={cabin.siding} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.96, 0]} castShadow>
        <boxGeometry args={[1.46, 0.14, 1.2]} />
        <meshStandardMaterial color={cabin.trim} roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 1.0525, 0]}>
        <boxGeometry args={[1.7, 0.05, 1.7]} />
        <meshStandardMaterial color={cabin.fascia} roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 1.3375, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.2, 0.525, 4]} />
        <meshStandardMaterial color={PALETTE.cabinRoof} roughness={0.94} flatShading />
      </mesh>
      <mesh position={[0.54, 1.18, -0.14]} rotation={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.18, 0.5, 0.18]} />
        <meshStandardMaterial color={cabin.chimney} flatShading />
      </mesh>
      <mesh position={[0, 0.2, 0.67]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.12, 0.3]} />
        <meshStandardMaterial color={cabin.porch} roughness={0.94} flatShading />
      </mesh>
      <mesh position={[0, 0.11, 0.81]}>
        <boxGeometry args={[0.6, 0.1, 0.27]} />
        <meshStandardMaterial color={cabin.step} roughness={0.94} flatShading />
      </mesh>

      <group position={[0, 0.35, 0.58]}>
        <group ref={doorPivotRef} position={[-0.18, 0, 0]}>
          <mesh
            position={[0.18, 0, 0]}
            onPointerEnter={handleHoverStart}
            onPointerLeave={handleHoverEnd}
            onClick={handleClick}
          >
            <boxGeometry args={[0.36, 0.56, 0.06]} />
            <meshStandardMaterial
              color={PALETTE.cabinDoor}
              emissive={hovered ? cabin.doorHover : cabin.doorIdle}
              emissiveIntensity={hovered ? 0.26 : 0.05}
              flatShading
            />
          </mesh>
        </group>
      </group>

      {[-0.3, 0.31].map((x) => (
        <group key={x} position={[x, 0.52, 0]}>
          <mesh position={[0, 0, 0.57]}>
            <boxGeometry args={[0.24, 0.23, 0.06]} />
            <meshStandardMaterial color={cabin.windowFrame} roughness={0.84} flatShading />
          </mesh>
          <mesh position={[0, 0, 0.602]}>
            <planeGeometry args={[0.184, 0.174]} />
            <meshStandardMaterial
              color={cabin.windowGlass}
              emissive={cabin.windowGlow}
              emissiveIntensity={0.8}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[0, -0.113, 0.592]}>
            <boxGeometry args={[0.24, 0.038, 0.09]} />
            <meshStandardMaterial color={cabin.trim} roughness={0.85} flatShading />
          </mesh>
        </group>
      ))}

      <mesh
        position={engravingPosition}
        onPointerEnter={handleHoverStart}
        onPointerLeave={handleHoverEnd}
        onClick={handleClick}
      >
        <planeGeometry args={[0.92, 0.22]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      <group position={engravingPosition} scale={hovered ? 1.1 : 1}>
        <Text
          fontSize={hovered ? 0.104 : 0.094}
          maxWidth={0.9}
          letterSpacing={0.028}
          anchorX="center"
          anchorY="middle"
          color={hovered ? cabin.label : '#7a592f'}
          outlineWidth={hovered ? 0.012 : 0.006}
          outlineColor={hovered ? cabin.labelOutline : '#2d210f'}
          depthOffset={-1}
        >
          Gallery
        </Text>
        <Text
          position={[0.006, -0.004, -0.004]}
          fontSize={hovered ? 0.104 : 0.094}
          maxWidth={0.9}
          letterSpacing={0.028}
          anchorX="center"
          anchorY="middle"
          color={hovered ? cabin.labelSubtle : '#c79b62'}
          fillOpacity={hovered ? 1 : 0.92}
          depthOffset={-1}
        >
          Gallery
        </Text>
      </group>
    </group>
  );
});
