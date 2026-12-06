"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import { MOTION_TIERS } from "@/config/sceneConfig";
import { animateValue } from "@/lib/animation";
import type { ExperienceEntry } from "./experienceData";
import type { ExperiencePatchOrigin, PatchAnchor } from "./experiencePatch";

const restingPatch = { xx: 1, xy: 0, yx: 0, yy: 1, x: 0, y: 0, lift: 1, reveal: 1, opacity: 1 };

function patchTransform(anchor: PatchAnchor, bounds: DOMRect) {
  const { center, horizontal, vertical } = anchor;
  return {
    xx: horizontal.x / bounds.width,
    xy: horizontal.y / bounds.width,
    yx: vertical.x / bounds.height,
    yy: vertical.y / bounds.height,
    x: center.x - (horizontal.x + vertical.x) / 2 - bounds.left,
    y: center.y - (horizontal.y + vertical.y) / 2 - bounds.top,
  };
}

export function ExperienceRoleSheet({
  entry,
  origin,
  titleId,
  closing,
  reducedMotion,
  onClose,
  onDismiss,
}: {
  entry: ExperienceEntry;
  origin: ExperiencePatchOrigin | null;
  titleId: string;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const patchRef = useRef<HTMLDivElement>(null);
  const artworkRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const motionRef = useRef({ ...restingPatch });
  const startedRef = useRef(false);

  useLayoutEffect(() => {
    const context = artworkRef.current?.getContext("2d");
    if (origin && context) context.drawImage(origin.artwork, 0, 0);
    closeRef.current?.focus({ preventScroll: true });
    origin?.setLifted(true);
    return () => origin?.setLifted(false);
  }, [origin]);

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const patch = patchRef.current;
    const mount = mountRef.current?.getBoundingClientRect();
    if (!overlay || !patch || !mount?.width || !mount.height) {
      if (closing) onDismiss();
      return;
    }

    const motion = motionRef.current;
    const paint = () => {
      const rise = 11 * Math.sin(Math.PI * motion.lift);
      patch.style.transform = `matrix(${motion.xx}, ${motion.xy}, ${motion.yx}, ${motion.yy}, ${motion.x}, ${motion.y - rise})`;
      patch.style.opacity = String(motion.opacity);
      overlay.style.setProperty("--experience-reveal", String(motion.reveal));
    };
    const finish = () => {
      if (closing) {
        origin?.setLifted(false);
        onDismiss();
      } else {
        patch.style.transform = "";
      }
    };

    if (reducedMotion) {
      startedRef.current = true;
      Object.assign(motion, restingPatch);
      paint();
      finish();
      return;
    }

    const anchor = closing ? origin?.getAnchor() : origin?.initialAnchor;
    const stumpPose = anchor ? patchTransform(anchor, mount) : null;
    if (!startedRef.current) {
      startedRef.current = true;
      Object.assign(motion, stumpPose
        ? { ...stumpPose, lift: 0, reveal: 0, opacity: 1 }
        : { ...restingPatch, reveal: 0, opacity: 0 });
    }
    paint();

    let destination: Partial<typeof restingPatch> = restingPatch;
    let duration: number = MOTION_TIERS.macro.overlayFadeDuration;
    if (stumpPose) {
      duration = closing ? MOTION_TIERS.medium.landmarkResetDuration : MOTION_TIERS.medium.landmarkNudgeDuration;
    }
    if (closing) {
      destination = stumpPose
        ? { ...stumpPose, lift: 0, reveal: 0, opacity: 1 }
        : { reveal: 0, opacity: 0 };
    }

    const tween = animateValue(motion, {
      ...destination,
      duration,
      ease: closing ? MOTION_TIERS.medium.easeInOut : MOTION_TIERS.medium.easeOut,
      onUpdate: paint,
      onComplete: finish,
    });
    return () => { tween.kill(); };
  }, [closing, onDismiss, origin, reducedMotion]);

  return (
    <div
      className="experience-sheet-overlay"
      ref={overlayRef}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="experience-sheet__scrim" aria-hidden="true" />
      <div
        className="experience-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${titleId}-company ${titleId}`}
        tabIndex={-1}
        onClick={(event) => {
          if (document.activeElement === document.body) event.currentTarget.focus({ preventScroll: true });
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            if (!event.repeat) onClose();
          } else if (event.key === "Tab" && event.shiftKey && (event.target === closeRef.current || event.target === event.currentTarget)) {
            event.preventDefault();
            const controls = event.currentTarget.querySelectorAll<HTMLElement>(".experience-sheet__body, a[href]");
            controls[controls.length - 1]?.focus();
          }
        }}
      >
        <div className="experience-sheet__surface" aria-hidden="true" />
        <header className="experience-sheet__header">
          <button className="experience-sheet__close" ref={closeRef} type="button" aria-label="Close" onClick={onClose}>
            <span className="experience-sheet__close-label">Close</span> <span aria-hidden="true">×</span>
          </button>
          <div className="experience-sheet__mount" ref={mountRef} aria-hidden="true">
            <div className="experience-sheet__patch" ref={patchRef}>
              {origin ? (
                <canvas ref={artworkRef} width={origin.artwork.width} height={origin.artwork.height} />
              ) : (
                <Image src={entry.placeholderImageSrc} alt="" width={96} height={72} className="experience-sheet__patch-fallback" />
              )}
            </div>
          </div>
          <div className="experience-sheet__identity">
            <p className="experience-sheet__company" id={`${titleId}-company`}>{entry.company}</p>
            <h2 id={titleId}>{entry.role}</h2>
            <div className="experience-sheet__meta">
              <span>{entry.date}</span>
              <span>{entry.location}</span>
            </div>
          </div>
        </header>
        <div className="experience-sheet__body" tabIndex={0} role="region" aria-label="Role details">
          <figure className="experience-sheet__visual">
            <a href={entry.detailImageSrc} target="_blank" rel="noreferrer" aria-label={`View full-size image for ${entry.company}`}>
              <Image
                src={entry.detailImageSrc}
                alt={`${entry.company} role image`}
                width={1200}
                height={700}
                sizes="(max-width: 720px) 90vw, 54rem"
                loading="eager"
              />
              <span aria-hidden="true">Full size ↗</span>
            </a>
          </figure>
          <div className="experience-sheet__writing">
            <section>
              <h3>Work highlights</h3>
              <ul>{entry.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
            </section>
            <section>
              <h3>Personal Relevance</h3>
              <p>{entry.whyItMattered}</p>
            </section>
          </div>
        </div>
        <span className="experience-sheet__focus-end" tabIndex={0} onFocus={() => closeRef.current?.focus({ preventScroll: true })} />
      </div>
    </div>
  );
}
