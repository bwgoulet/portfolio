"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { animateValue } from "@/lib/animation";
import { POKER_LID_NOTE_TEXT, POKER_NOTE_HEIGHT, POKER_NOTE_WIDTH, type GalleryPokerPickup } from "./galleryPoker";
import { fitLandmarkAnchor } from "./landmarkProjection";

const readingPose = { xx: 1, xy: 0, yx: 0, yy: 1, x: 0, y: 0, opacity: 1 };

export function HeldPokerNote({ pickup, closing, reducedMotion, onClose, onReturned }: {
  pickup: GalleryPokerPickup;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onReturned: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef({ ...readingPose });
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  const readable = ready && !closing;

  useLayoutEffect(() => {
    pickup.setNoteLifted(true);
    return () => pickup.setNoteLifted(false);
  }, [pickup]);

  useLayoutEffect(() => {
    const mount = mountRef.current;
    const paper = paperRef.current;
    if (!mount || !paper) return;

    const bounds = mount.getBoundingClientRect();
    const anchor = bounds.width && bounds.height ? pickup.getNoteAnchor() : null;
    const clipPose = anchor ? { ...fitLandmarkAnchor(anchor, bounds), opacity: 1 } : { ...readingPose, opacity: 0 };
    const motion = motionRef.current;
    const target = closing ? clipPose : readingPose;

    function paint() {
      if (!paper) return;
      paper.style.transform = `matrix(${motion.xx}, ${motion.xy}, ${motion.yx}, ${motion.yy}, ${motion.x}, ${motion.y})`;
      paper.style.opacity = String(motion.opacity);
    }

    function finish() {
      if (!paper) return;
      if (closing) {
        paper.style.visibility = "hidden";
        pickup.setNoteLifted(false);
        onReturned();
      } else {
        setReady(true);
      }
    }

    if (!closing && !started.current) {
      started.current = true;
      Object.assign(motion, clipPose);
    }
    if (reducedMotion) {
      Object.assign(motion, target);
      paint();
      finish();
      return;
    }

    paint();
    const tween = animateValue(motion, {
      ...target,
      duration: closing ? 0.26 : 0.32,
      ease: "power2.inOut",
      onUpdate: paint,
      onComplete: finish,
    });
    return () => { tween.kill(); };
  }, [closing, onReturned, pickup, reducedMotion]);

  useLayoutEffect(() => {
    if (readable) paperRef.current?.focus({ preventScroll: true });
  }, [readable]);

  return (
    <div className="gallery-poker-note-mount" ref={mountRef} style={{ aspectRatio: POKER_NOTE_WIDTH / POKER_NOTE_HEIGHT }}>
      <div
        className="gallery-poker-note-paper"
        data-readable={readable || undefined}
        ref={paperRef}
        role="region"
        aria-label="Poker note"
        tabIndex={0}
        inert={!readable}
      >
        {POKER_LID_NOTE_TEXT}
      </div>
      <button
        type="button"
        className="gallery-object-action gallery-poker-note-return"
        hidden={!readable}
        onClick={onClose}
      >
        Return note
      </button>
    </div>
  );
}
