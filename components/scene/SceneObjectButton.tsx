'use client';

import { Html } from '@react-three/drei';
import { useCallback, useId } from 'react';
import type { Vector3Tuple } from 'three';

type SceneObjectButtonProps = {
  id: string;
  label: string;
  description?: string;
  showDescription?: boolean;
  position: Vector3Tuple;
  enabled: boolean;
  focusStyle?: 'label' | 'note';
  showFocus?: boolean;
  onActivate: () => void;
  onRegister: (id: string, control: HTMLButtonElement | null) => void;
  onFocusChange?: (focusVisible: boolean, hasFocus: boolean) => void;
};

export function SceneObjectButton({
  id,
  label,
  description,
  showDescription = false,
  position,
  enabled,
  focusStyle = 'label',
  showFocus = true,
  onActivate,
  onRegister,
  onFocusChange,
}: SceneObjectButtonProps) {
  const descriptionId = useId();
  const registerControl = useCallback(
    (control: HTMLButtonElement | null) => onRegister(id, control),
    [id, onRegister],
  );

  return (
    <Html center position={position} wrapperClass="scene-object-anchor" zIndexRange={[12, 4]}>
      <button
        ref={registerControl}
        className="scene-object-button"
        data-focus-style={focusStyle}
        data-hide-focus={!showFocus || undefined}
        type="button"
        tabIndex={enabled ? 0 : -1}
        aria-label={label}
        aria-describedby={description ? descriptionId : undefined}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          if (enabled) onActivate();
        }}
        onFocus={(event) => onFocusChange?.(event.currentTarget.matches(':focus-visible'), true)}
        onBlur={() => onFocusChange?.(false, false)}
      >
        {focusStyle === 'label' && <span aria-hidden="true">{label}</span>}
      </button>
      {description && (
        <span className="project-award-label scene-object-description" id={descriptionId} hidden={!showDescription}>
          {description}
        </span>
      )}
    </Html>
  );
}
