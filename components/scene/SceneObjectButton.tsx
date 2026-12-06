'use client';

import { Html } from '@react-three/drei';
import { useCallback } from 'react';
import type { Vector3Tuple } from 'three';

type SceneObjectButtonProps = {
  id: string;
  label: string;
  position: Vector3Tuple;
  enabled: boolean;
  onActivate: () => void;
  onRegister: (id: string, control: HTMLButtonElement | null) => void;
  onFocusChange?: (focused: boolean) => void;
};

export function SceneObjectButton({
  id,
  label,
  position,
  enabled,
  onActivate,
  onRegister,
  onFocusChange,
}: SceneObjectButtonProps) {
  const registerControl = useCallback(
    (control: HTMLButtonElement | null) => onRegister(id, control),
    [id, onRegister],
  );

  return (
    <Html center position={position} wrapperClass="scene-object-anchor" zIndexRange={[12, 4]}>
      <button
        ref={registerControl}
        className="scene-object-button"
        type="button"
        tabIndex={enabled ? 0 : -1}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          if (enabled) onActivate();
        }}
        onFocus={(event) => onFocusChange?.(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => onFocusChange?.(false)}
      >
        <span>{label}</span>
      </button>
    </Html>
  );
}
