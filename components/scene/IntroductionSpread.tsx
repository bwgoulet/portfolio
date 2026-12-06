"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import introImage from "@/public/introimage.jpg";
import { MOTION_TIERS } from "@/config/sceneConfig";
import { animateValue } from "@/lib/animation";
import { INTRODUCTION_CONTACT, INTRODUCTION_PARAGRAPHS } from "./introductionData";
import { INTRO_PRINT_SIZE, type IntroductionOrigin } from "./introductionPresentation";
import type { LandmarkPlaneAnchor } from "./landmarkProjection";

function IntroductionPortrait({ decorative = false }: { decorative?: boolean }) {
  return (
    <Image
      src={introImage}
      alt={decorative ? "" : "Ben Goulet"}
      width={introImage.width}
      height={introImage.height}
      loading="eager"
      unoptimized
    />
  );
}

function prepareFlight(element: HTMLDivElement, mount: HTMLElement, overlay: DOMRect, anchor: LandmarkPlaneAnchor | null) {
  const bounds = mount.getBoundingClientRect();
  if (!anchor || !bounds.width || !bounds.height) return null;

  const left = bounds.left - overlay.left;
  const top = bounds.top - overlay.top;
  const { horizontal, vertical, center } = anchor;
  const scaleX = horizontal.x / bounds.width;
  const shearY = horizontal.y / bounds.width;
  const shearX = vertical.x / bounds.height;
  const scaleY = vertical.y / bounds.height;
  const offsetX = center.x - (horizontal.x + vertical.x) / 2 - bounds.left;
  const offsetY = center.y - (horizontal.y + vertical.y) / 2 - bounds.top;

  Object.assign(element.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
    visibility: "visible",
  });

  return (progress: number) => {
    const remaining = 1 - progress;
    const lift = 11 * Math.sin(Math.PI * progress);
    element.style.transform = `matrix(${progress + scaleX * remaining}, ${shearY * remaining}, ${shearX * remaining}, ${progress + scaleY * remaining}, ${offsetX * remaining}, ${offsetY * remaining - lift})`;
  };
}

export function IntroductionSpread({ origin, reducedMotion, onClose }: {
  origin: IntroductionOrigin | null;
  reducedMotion: boolean;
  onClose: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const portraitMountRef = useRef<HTMLDivElement>(null);
  const noteMountRef = useRef<HTMLElement>(null);
  const portraitFlightRef = useRef<HTMLDivElement>(null);
  const noteFlightRef = useRef<HTMLDivElement>(null);
  const paperArtworkRef = useRef<HTMLCanvasElement>(null);
  const finishedRef = useRef(false);

  useLayoutEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    if (origin) paperArtworkRef.current?.getContext("2d")?.drawImage(origin.noteArtwork, 0, 0);
    origin?.setLifted(true);
    return () => origin?.setLifted(false);
  }, [origin]);

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const portraitMount = portraitMountRef.current;
    const noteMount = noteMountRef.current;
    const portrait = portraitFlightRef.current;
    const note = noteFlightRef.current;
    const paper = paperArtworkRef.current;
    if (!overlay || !portraitMount || !noteMount || !portrait || !note || !paper) return;

    const finish = () => {
      finishedRef.current = true;
      overlay.style.setProperty("--intro-reveal", "1");
      overlay.style.setProperty("--intro-portrait", "1");
      overlay.style.setProperty("--intro-copy", "1");
      portrait.style.visibility = "hidden";
      note.style.visibility = "hidden";
    };

    if (reducedMotion || finishedRef.current) {
      finish();
      return;
    }

    const bounds = overlay.getBoundingClientRect();
    const movePortrait = prepareFlight(portrait, portraitMount, bounds, origin?.portrait ?? null);
    const moveNote = prepareFlight(note, noteMount, bounds, origin?.note ?? null);
    const motion = { progress: 0 };
    const paint = () => {
      const { progress } = motion;
      const noteProgress = Math.max(0, (progress - 0.12) / 0.88);
      const unfold = Math.max(0, (noteProgress - 0.25) / 0.75);

      movePortrait?.(progress);
      if (moveNote) {
        moveNote(noteProgress);
        paper.style.transform = `perspective(50rem) rotateY(${-76 * unfold}deg)`;
        paper.style.opacity = String(1 - unfold);
      }
      overlay.style.setProperty("--intro-reveal", String(Math.min(1, progress * 1.35)));
      overlay.style.setProperty("--intro-portrait", String(movePortrait ? 0 : progress));
      overlay.style.setProperty("--intro-copy", String(moveNote ? unfold : progress));
    };

    paint();
    const tween = animateValue(motion, {
      progress: 1,
      duration: movePortrait || moveNote ? MOTION_TIERS.medium.landmarkNudgeDuration + 0.08 : MOTION_TIERS.macro.overlayFadeDuration,
      ease: MOTION_TIERS.medium.easeOut,
      onUpdate: paint,
      onComplete: finish,
    });
    return () => { tween.kill(); };
  }, [origin, reducedMotion]);

  const portraitRatio = INTRO_PRINT_SIZE[0] / INTRO_PRINT_SIZE[1];

  return (
    <div
      className="introduction-spread-overlay"
      ref={overlayRef}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="introduction-spread__scrim" aria-hidden="true" />
      <div
        className="introduction-spread"
        role="dialog"
        aria-modal="true"
        aria-labelledby="introduction-title"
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
            const links = event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[href]");
            links[links.length - 1]?.focus();
          }
        }}
      >
        <div className="introduction-spread__toolbar">
          <button className="introduction-spread__close" ref={closeRef} type="button" onClick={onClose}>
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="introduction-spread__body" tabIndex={0} role="region" aria-label="Introduction details">
          <div className="introduction-spread__layout">
            <div className="introduction-spread__portrait-mount" ref={portraitMountRef} style={{ aspectRatio: portraitRatio }}>
              <div className="introduction-spread__print">
                <IntroductionPortrait />
              </div>
            </div>
            <section className="introduction-spread__note" ref={noteMountRef}>
              <h2 id="introduction-title">Introduction</h2>
              {INTRODUCTION_PARAGRAPHS.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              <div className="introduction-spread__links">
                <a href={INTRODUCTION_CONTACT.resumeHref} target="_blank" rel="noreferrer">View official resume <span aria-hidden="true">↗</span></a>
                <a href={`mailto:${INTRODUCTION_CONTACT.email}`}>Email</a>
              </div>
            </section>
          </div>
        </div>
        <span className="introduction-spread__focus-end" tabIndex={0} onFocus={() => closeRef.current?.focus({ preventScroll: true })} />
      </div>
      <div className="introduction-spread__flight" ref={noteFlightRef} aria-hidden="true">
        <canvas ref={paperArtworkRef} width={origin?.noteArtwork.width} height={origin?.noteArtwork.height} />
      </div>
      <div className="introduction-spread__flight introduction-spread__print" ref={portraitFlightRef} aria-hidden="true">
        <IntroductionPortrait decorative />
      </div>
    </div>
  );
}
