'use client';

import { memo, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Group } from 'three';
import { SCENE_ANCHORS } from '@/config/sceneConfig';
import { CabinDoor, CabinExterior } from './CabinExterior';
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from './landmarkPointer';

const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? 'pointer' : 'auto';
};

type CabinProps = {
  visible: boolean;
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
  visible,
  interactiveEnabled,
  hovered,
  isDoorOpen,
  onHoverChange,
  onClick,
  onDoorOpenStart,
  onDoorOpenComplete,
  cabinRef
}: CabinProps) {
  const doorPivotRef = useRef<Group>(null);
  const hasNotifiedDoorStartRef = useRef(false);
  const hasNotifiedDoorCompleteRef = useRef(false);
  const DOOR_OPEN_ANGLE = -Math.PI * 0.52;

  useLayoutEffect(() => {
    if (!isDoorOpen) {
      if (doorPivotRef.current) doorPivotRef.current.rotation.y = 0;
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
    if (!visible || !doorPivot) return;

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
    onHoverChange(true);
    setInteractiveCursor(true);
  };

  const handleHoverEnd = (event: ThreeEvent<PointerEvent>) => {
    if (pointerRemainsOnTarget(event)) return;
    onHoverChange(false);
    setInteractiveCursor(false);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta <= LANDMARK_CLICK_SLOP) onClick();
  };

  return (
    <group
      ref={cabinRef}
      visible={visible}
      position={SCENE_ANCHORS.cabin}
      rotation={[0, -0.46, 0]}
      scale={1.28}
      onPointerEnter={interactiveEnabled ? handleHoverStart : undefined}
      onPointerLeave={interactiveEnabled ? handleHoverEnd : undefined}
      onClick={interactiveEnabled ? handleClick : undefined}
    >
      <CabinExterior />
      <CabinDoor hovered={hovered} pivotRef={doorPivotRef} />
    </group>
  );
});
