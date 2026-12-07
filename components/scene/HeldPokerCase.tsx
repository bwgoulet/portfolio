"use client";

import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { POKER_DEALER_BACK_TEXT, type GalleryPokerPickup } from "./galleryPoker";
import { HeldPokerNote } from "./HeldPokerNote";
import { OverlayCloseButton, OverlayFocusGuard, useOverlayDismiss } from "./overlayDismissal";

type Phase = "lifting" | "held" | "flipping" | "revealed" | "reseating" | "reading" | "clipping" | "returning";

export function HeldPokerCase({ pickup, reducedMotion, onDismiss }: {
  pickup: GalleryPokerPickup;
  reducedMotion: boolean;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLButtonElement>(null);
  const returnAfterDetail = useRef(false);
  const focusReturnedNote = useRef(false);
  const messageId = useId();
  const [phase, setPhase] = useState<Phase>("lifting");
  const [targets, setTargets] = useState<ReturnType<GalleryPokerPickup["getTargets"]>>(null);
  const returning = phase === "returning";
  const movingCase = phase === "lifting" || returning;
  const chipRevealed = phase === "revealed";
  const chipReady = targets !== null && (phase === "held" || chipRevealed);
  const noteOpen = phase === "reading" || phase === "clipping";
  const noteTarget = phase === "held" ? targets?.note : null;

  function dismiss() {
    if (returning) return;
    if (phase === "reseating" || phase === "clipping") {
      returnAfterDetail.current = true;
      return;
    }
    if (phase === "reading") {
      setPhase("clipping");
      return;
    }
    setPhase(phase === "flipping" || chipRevealed ? "reseating" : "returning");
  }

  const { backdropProps, onDialogKeyDown } = useOverlayDismiss(dismiss, dialogRef);
  const finishNoteReturn = useCallback(() => {
    focusReturnedNote.current = !returnAfterDetail.current;
    setTargets(pickup.getTargets());
    setPhase(returnAfterDetail.current ? "returning" : "held");
  }, [pickup]);

  useLayoutEffect(() => () => pickup.restore(), [pickup]);

  useLayoutEffect(() => {
    if (!movingCase) return;
    return pickup.move(!returning, reducedMotion, () => {
      if (returning) {
        onDismiss();
      } else {
        pickup.resize();
        setTargets(pickup.getTargets());
        setPhase("held");
      }
    });
  }, [movingCase, onDismiss, pickup, reducedMotion, returning]);

  useLayoutEffect(() => {
    if (phase !== "flipping" && phase !== "reseating") return;
    const reveal = phase === "flipping";
    return pickup.flip(reveal, reducedMotion, () => {
      setTargets(pickup.getTargets());
      setPhase(reveal ? "revealed" : returnAfterDetail.current ? "returning" : "held");
    });
  }, [phase, pickup, reducedMotion]);

  useLayoutEffect(() => {
    const returnedNote = focusReturnedNote.current ? noteRef.current : null;
    focusReturnedNote.current = false;
    (chipReady ? returnedNote ?? chipRef.current : dialogRef.current)?.focus({ preventScroll: true });
  }, [chipReady, phase]);

  useLayoutEffect(() => {
    if (reducedMotion) pickup.hoverDealer(false, true);
  }, [pickup, reducedMotion]);

  useLayoutEffect(() => {
    if (movingCase) return;
    let frame = 0;
    function resize() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        pickup.resize();
        setTargets(pickup.getTargets());
      });
    }
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [movingCase, pickup]);

  return (
    <div className="note-detail gallery-poker-overlay" {...backdropProps}>
      <div
        className="gallery-poker-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Poker case"
        tabIndex={-1}
        ref={dialogRef}
        onKeyDown={onDialogKeyDown}
      >
        <OverlayFocusGuard start />
        <OverlayCloseButton
          onClose={dismiss}
          label={noteOpen ? "Return poker note" : phase === "held" || movingCase ? "Return poker case to the table" : "Return dealer chip"}
        />
        {phase === "held" && targets && (
          <div className="gallery-poker-case-hit" style={targets.case} aria-hidden="true" />
        )}
        {chipReady && (
          <button
            className="gallery-dealer-button"
            type="button"
            ref={chipRef}
            style={targets.chip}
            aria-label={chipRevealed ? "Return dealer chip" : "Flip dealer chip"}
            aria-describedby={chipRevealed ? messageId : undefined}
            onPointerEnter={(event) => {
              if (!chipRevealed && event.pointerType === "mouse") pickup.hoverDealer(true, reducedMotion);
            }}
            onPointerLeave={(event) => {
              if (!chipRevealed && event.pointerType === "mouse") pickup.hoverDealer(false, reducedMotion);
            }}
            onClick={() => chipRevealed ? dismiss() : setPhase("flipping")}
          >
            <span
              className="gallery-dealer-rim"
              style={{ width: targets.chip.width, height: targets.chip.height }}
              aria-hidden="true"
            />
          </button>
        )}
        {chipRevealed && <span id={messageId} hidden>{POKER_DEALER_BACK_TEXT}</span>}
        {noteTarget && (
          <button
            className="gallery-poker-note-trigger"
            type="button"
            ref={noteRef}
            style={noteTarget}
            aria-label="Read poker note"
            onClick={() => {
              pickup.hoverDealer(false, reducedMotion);
              setPhase("reading");
            }}
          />
        )}
        {noteOpen && (
          <HeldPokerNote
            pickup={pickup}
            closing={phase === "clipping"}
            reducedMotion={reducedMotion}
            onClose={dismiss}
            onReturned={finishNoteReturn}
          />
        )}
        <OverlayFocusGuard />
      </div>
    </div>
  );
}
