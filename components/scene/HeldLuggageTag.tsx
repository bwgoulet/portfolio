"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { INTRODUCTION_CONTACT } from "./introductionData";
import type { LuggageTagPickup } from "./luggageTagPickup";
import { OverlayCloseButton, OverlayFocusGuard, useOverlayDismiss } from "./overlayDismissal";

export function HeldLuggageTag({ pickup, closing, reducedMotion, onClose, onDismiss }: {
  pickup: LuggageTagPickup;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [settled, setSettled] = useState(false);
  const [faces, setFaces] = useState<ReturnType<LuggageTagPickup["getFaces"]>>(null);
  const { backdropProps, onDialogKeyDown } = useOverlayDismiss(onClose, dialogRef);

  useLayoutEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
    return () => pickup.restore();
  }, [pickup]);

  useLayoutEffect(() => {
    if (closing) {
      dialogRef.current?.focus({ preventScroll: true });
      return pickup.move(false, reducedMotion, onDismiss);
    }
    return pickup.move(true, reducedMotion, () => {
      setFaces(pickup.getFaces());
      setSettled(true);
    });
  }, [closing, onDismiss, pickup, reducedMotion]);

  useLayoutEffect(() => {
    if (!settled || closing) return;
    let frame = 0;
    const resize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        pickup.resize();
        setFaces(pickup.getFaces());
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
  }, [closing, pickup, settled]);

  const ready = settled && !closing && faces !== null;
  return (
    <div className="note-detail luggage-tag-overlay" {...backdropProps}>
      <div
        className="luggage-tag-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ready ? undefined : "Résumé and contact tag"}
        aria-labelledby={ready ? titleId : undefined}
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
      >
        <OverlayFocusGuard start />
        <OverlayCloseButton onClose={onClose} label="Return luggage tag to backpack" />
        {ready && (
          <>
            <div className="luggage-tag-hit" style={faces.tag} aria-hidden="true" />
            <div className="luggage-tag-paper" style={faces.insert}>
              <h2 id={titleId}>Ben Goulet</h2>
              <div className="luggage-tag-actions">
                <a className="luggage-tag-primary" href={INTRODUCTION_CONTACT.resumeHref} target="_blank" rel="noreferrer">
                  View résumé
                </a>
                <a href={INTRODUCTION_CONTACT.emailHref}>
                  <span>Email</span>
                  {INTRODUCTION_CONTACT.email}
                </a>
                <a href={INTRODUCTION_CONTACT.phoneHref}>
                  <span>Call</span>
                  {INTRODUCTION_CONTACT.phone}
                </a>
              </div>
            </div>
          </>
        )}
        <OverlayFocusGuard />
      </div>
    </div>
  );
}
