"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { GalleryControllerPickup } from "./galleryPresentation";
import { OverlayCloseButton, OverlayFocusGuard, useOverlayDismiss } from "./overlayDismissal";

export function HeldController({ pickup, closing, covered, reducedMotion, onPlay, onClose, onDismiss }: {
  pickup: GalleryControllerPickup;
  closing: boolean;
  covered: boolean;
  reducedMotion: boolean;
  onPlay: () => void;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cancelPress = useRef<(() => void) | null>(null);
  const wasCovered = useRef(false);
  const [settled, setSettled] = useState(false);
  const [buttonPosition, setButtonPosition] = useState<ReturnType<GalleryControllerPickup["getButtonPosition"]>>(null);
  const { backdropProps, onDialogKeyDown } = useOverlayDismiss(onClose, dialogRef);

  useLayoutEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      cancelPress.current?.();
      pickup.restore();
    };
  }, [pickup]);

  useLayoutEffect(() => {
    if (closing) {
      cancelPress.current?.();
      cancelPress.current = null;
      return pickup.move(false, reducedMotion, onDismiss);
    }
    return pickup.move(true, reducedMotion, () => {
      setButtonPosition(pickup.getButtonPosition());
      setSettled(true);
    });
  }, [closing, onDismiss, pickup, reducedMotion]);

  useLayoutEffect(() => {
    if (covered) wasCovered.current = true;
    else if (wasCovered.current) {
      wasCovered.current = false;
      buttonRef.current?.focus({ preventScroll: true });
    } else if (settled && !closing && document.activeElement === dialogRef.current) {
      buttonRef.current?.focus({ preventScroll: true });
    }
  }, [closing, covered, settled]);

  useLayoutEffect(() => {
    if (!settled || closing) return;
    let frame = 0;
    const resize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        pickup.resize();
        setButtonPosition(pickup.getButtonPosition());
      });
    };
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [closing, pickup, settled]);

  function pressA() {
    if (!settled || covered || closing || cancelPress.current) return;
    if (reducedMotion) {
      onPlay();
      return;
    }
    cancelPress.current = pickup.press(() => {
      cancelPress.current = null;
      onPlay();
    });
  }

  return (
    <div className="note-detail gallery-controller-overlay" {...(!covered && backdropProps)}>
      <div
        className="gallery-controller-panel"
        data-held={settled && !closing || undefined}
        role="dialog"
        aria-modal={covered ? undefined : true}
        aria-label="GameCube controller"
        inert={covered}
        tabIndex={-1}
        ref={dialogRef}
        onKeyDown={onDialogKeyDown}
      >
        <OverlayFocusGuard start />
        <OverlayCloseButton onClose={onClose} label="Return controller to shelf" />
        {settled && !closing && (
          <button
            className="gallery-controller-a"
            type="button"
            ref={buttonRef}
            aria-label="Press A to play Along the Watchtower"
            aria-haspopup="dialog"
            style={{ left: buttonPosition?.x ?? "50%", top: buttonPosition?.y ?? "65%" }}
            onClick={pressA}
          >
            <span aria-hidden="true">A</span>
          </button>
        )}
        <OverlayFocusGuard />
      </div>
    </div>
  );
}
