"use client";

import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { GalleryDetail, GalleryPhoto } from "./cabinAssets";
import type { GalleryMediaOrigin } from "./galleryPresentation";
import { GalleryViewer } from "./GalleryViewer";
import { VHS_DESCRIPTION, VHS_TITLE, type GalleryVhsPickup } from "./galleryVhs";
import { OverlayCloseButton, OverlayFocusGuard, useOverlayDismiss } from "./overlayDismissal";

export function GalleryVhsViewer({ entry, pickup, origin, closing, reducedMotion, onClose, onDismiss }: {
  entry: GalleryPhoto | GalleryDetail;
  pickup: GalleryVhsPickup;
  origin: GalleryMediaOrigin | null;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const [phase, setPhase] = useState<"lifting" | "held" | "inserting" | "playing" | "returning">("lifting");
  const [targets, setTargets] = useState<ReturnType<GalleryVhsPickup["getTargets"]>>(null);
  const descriptionId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const { backdropProps, onDialogKeyDown } = useOverlayDismiss(onClose, dialog);
  const ejectTape = useCallback(() => setPhase("returning"), []);

  useLayoutEffect(() => () => pickup.restore(), [pickup]);

  useLayoutEffect(() => {
    if (phase === "playing") return;
    if (closing || phase === "returning") {
      dialog.current?.focus({ preventScroll: true });
      return pickup.returnHome(reducedMotion, onDismiss);
    }
    if (phase === "lifting") {
      dialog.current?.focus({ preventScroll: true });
      return pickup.lift(reducedMotion, () => {
        setTargets(pickup.getTargets());
        setPhase("held");
      });
    }
    if (phase === "inserting") {
      dialog.current?.focus({ preventScroll: true });
      return pickup.insert(reducedMotion, () => setPhase("playing"));
    }
  }, [phase, closing, onDismiss, pickup, reducedMotion]);

  useLayoutEffect(() => {
    if (phase !== "held" || closing) return;
    let frame = 0;
    const resize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        pickup.resize();
        setTargets(pickup.getTargets());
      });
    };
    const disconnect = pickup.observeViewport(resize);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", resize);
    return () => {
      window.cancelAnimationFrame(frame);
      disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", resize);
    };
  }, [phase, closing, pickup]);

  const ready = phase === "held" && targets !== null && !closing;
  useLayoutEffect(() => {
    if (ready) play.current?.focus({ preventScroll: true });
  }, [ready]);

  if (phase === "playing") {
    return (
      <GalleryViewer entry={entry} origin={origin} closing={closing} reducedMotion={reducedMotion}
        onClose={onClose} onDismiss={ejectTape} />
    );
  }

  return (
    <div className="note-detail gallery-vhs-overlay" data-phase={phase} {...backdropProps}>
      <div className="gallery-vhs-dialog" ref={dialog} role="dialog" aria-modal="true"
        aria-label={`${VHS_TITLE} VHS cassette`} tabIndex={-1} onKeyDown={onDialogKeyDown}>
        <OverlayFocusGuard start />
        <OverlayCloseButton onClose={onClose} label="Return VHS to the table" />
        {ready && (
          <>
            <div className="gallery-vhs-hit" style={targets.body} aria-hidden="true" />
            <p id={descriptionId} hidden>{VHS_DESCRIPTION}</p>
            <button
              className="gallery-vhs-play"
              ref={play}
              type="button"
              aria-label="Play Carolina in My Mind"
              aria-describedby={descriptionId}
              style={{
                left: targets.play.left + targets.play.width / 2,
                top: targets.play.top + targets.play.height / 2,
                width: targets.play.width,
                height: targets.play.height,
              }}
              onClick={() => setPhase("inserting")}
            >
              <span aria-hidden="true" style={{ width: targets.play.width, height: targets.play.height }} />
            </button>
          </>
        )}
        <OverlayFocusGuard />
      </div>
    </div>
  );
}
