"use client";

import { useRef, type HTMLAttributes, type KeyboardEvent, type RefObject } from "react";

function focusDialogEdge(dialog: HTMLElement, last: boolean) {
  const controls = Array.from(dialog.querySelectorAll<HTMLElement>("a[href], button, iframe, video[controls], [tabindex]"))
    .filter((element) => element.tabIndex >= 0 && !element.matches(":disabled, .overlay-focus-guard") &&
      !element.closest("[inert]") && element.getClientRects().length > 0);
  ((last ? controls[controls.length - 1] : controls[0]) ?? dialog).focus({ preventScroll: true });
}

export function handleOverlayKeyDown(event: KeyboardEvent<HTMLElement>, onClose: () => void) {
  if (event.defaultPrevented) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) onClose();
  } else if (event.key === "Tab" && (event.target === event.currentTarget ||
    (event.target instanceof HTMLElement && event.target.tabIndex < 0))) {
    event.preventDefault();
    focusDialogEdge(event.currentTarget, event.shiftKey);
  }
}

export function useOverlayDismiss(onClose: () => void, dialogRef: RefObject<HTMLElement | null>) {
  const backdropPress = useRef<{ x: number; y: number } | null>(null);

  const backdropProps: HTMLAttributes<HTMLDivElement> = {
    onPointerDown(event) {
      backdropPress.current = event.target === event.currentTarget && event.button === 0 && event.isPrimary
        ? { x: event.clientX, y: event.clientY }
        : null;
    },
    onPointerUp(event) {
      const press = backdropPress.current;
      if (press && (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10 ||
        document.elementFromPoint(event.clientX, event.clientY) !== event.currentTarget)) {
        backdropPress.current = null;
      }
    },
    onPointerCancel() { backdropPress.current = null; },
    onClick(event) {
      const pressedBackdrop = backdropPress.current !== null;
      backdropPress.current = null;
      if (event.target instanceof Element && event.target.closest("a[href]")) return;
      if (pressedBackdrop && event.target === event.currentTarget) {
        event.stopPropagation();
        onClose();
      } else if (document.activeElement === document.body) {
        dialogRef.current?.focus({ preventScroll: true });
      }
    },
  };

  function onDialogKeyDown(event: KeyboardEvent<HTMLElement>) {
    handleOverlayKeyDown(event, onClose);
  }

  return { backdropProps, onDialogKeyDown };
}

// Trap focus at the boundary without intercepting Tab inside native media controls.
export function OverlayFocusGuard({ start = false }: { start?: boolean }) {
  return (
    <span className="overlay-focus-guard" tabIndex={0} onFocus={({ currentTarget }) => {
      if (currentTarget.parentElement) focusDialogEdge(currentTarget.parentElement, start);
    }} />
  );
}

export function OverlayCloseButton({ onClose, label = "Close" }: { onClose: () => void; label?: string }) {
  return <button className="overlay-close-assistive" type="button" tabIndex={-1} onClick={onClose}>{label}</button>;
}
