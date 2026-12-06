import type { ThreeEvent } from '@react-three/fiber';

// R3F can report a leave from one mesh while the pointer is still over a sibling.
export function pointerRemainsOnTarget(event: ThreeEvent<PointerEvent>) {
  return event.intersections.some((hit) => hit.eventObject === event.eventObject);
}

// Allow small movement during a tap without treating a drag as a landmark click.
export const LANDMARK_CLICK_SLOP = 8;
