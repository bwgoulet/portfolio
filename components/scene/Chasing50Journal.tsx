"use client";

import Image from "next/image";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { MOTION_TIERS } from "@/config/sceneConfig";
import { animateValue } from "@/lib/animation";
import {
  CHASING50_COVER_CLOTH,
  CHASING50_COVER_COLOR,
  CHASING50_COVER_RATIO,
  CHASING50_COVER_SPINE,
  CHASING50_PAGE_COLOR,
  CHASING50_PAGE_EDGE_COLOR,
  CHASING50_PHOTO,
  CHASING50_PHOTO_IMAGE,
  type Chasing50BookOrigin,
} from "./chasing50Cover";
import { Chasing50IntroBook } from "./StateDetailCard";

const coverStyle = {
  "--chasing50-cover-ratio": CHASING50_COVER_RATIO,
  "--chasing50-cover-green": CHASING50_COVER_COLOR,
  "--chasing50-spine-color": CHASING50_COVER_SPINE.color,
  "--chasing50-spine-width": `${CHASING50_COVER_SPINE.width * 100}%`,
  "--chasing50-spine-seam-color": CHASING50_COVER_SPINE.seamColor,
  "--chasing50-spine-seam-width": `${CHASING50_COVER_SPINE.seamWidth * 100}%`,
  "--chasing50-page-color": CHASING50_PAGE_COLOR,
  "--chasing50-page-edge-color": CHASING50_PAGE_EDGE_COLOR,
  "--chasing50-cloth-spacing": `${CHASING50_COVER_CLOTH.spacing * 100}cqi`,
  "--chasing50-cloth-thread-width": `${CHASING50_COVER_CLOTH.threadWidth * 100}cqi`,
  "--chasing50-cloth-shadow": CHASING50_COVER_CLOTH.shadow,
  "--chasing50-cloth-highlight": CHASING50_COVER_CLOTH.highlight,
  "--chasing50-photo-border-width": `${CHASING50_PHOTO.borderWidth * 100}cqi`,
  "--chasing50-photo-border-color": CHASING50_PHOTO.borderColor,
  "--chasing50-photo-corner-size": `${CHASING50_PHOTO.cornerSize * 100}%`,
  "--chasing50-photo-corner-color": CHASING50_PHOTO.cornerColor,
} as CSSProperties;

function CoverArtwork({ decorative = false }: { decorative?: boolean }) {
  return (
    <span
      className="chasing50-cover__photo"
      style={{
        left: `${CHASING50_PHOTO.left * 100}%`,
        top: `${CHASING50_PHOTO.top * 100}%`,
        width: `${CHASING50_PHOTO.width * 100}%`,
        height: `${CHASING50_PHOTO.height * 100}%`,
      }}
    >
      <Image
        src={CHASING50_PHOTO_IMAGE.src}
        alt={decorative ? "" : CHASING50_PHOTO_IMAGE.alt}
        width={CHASING50_PHOTO_IMAGE.width}
        height={CHASING50_PHOTO_IMAGE.height}
        unoptimized
        loading="eager"
      />
    </span>
  );
}

function CoverView({
  origin,
  reducedMotion,
  onOpen,
  onClose,
}: {
  origin: Chasing50BookOrigin | null;
  reducedMotion: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const hasSettled = useRef(false);

  useLayoutEffect(() => {
    coverRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const cover = coverRef.current;
    const overlay = overlayRef.current;
    if (!cover || !overlay) return;

    const finish = () => {
      hasSettled.current = true;
      cover.style.transform = "";
      cover.style.opacity = "";
      overlay.style.setProperty("--chasing50-cover-reveal", "1");
    };
    if (reducedMotion || hasSettled.current) {
      finish();
      return;
    }

    const bounds = cover.getBoundingClientRect();
    const anchor = bounds.width && bounds.height ? origin?.anchor : null;
    const motion = { progress: 0 };
    const paint = () => {
      const { progress } = motion;
      const remaining = 1 - progress;
      overlay.style.setProperty("--chasing50-cover-reveal", String(progress));
      if (!anchor) {
        cover.style.opacity = String(progress);
        return;
      }
      const { center, horizontal, vertical } = anchor;
      const offsetX = center.x - (horizontal.x + vertical.x) / 2 - bounds.left;
      const offsetY = center.y - (horizontal.y + vertical.y) / 2 - bounds.top;
      const lift = 10 * Math.sin(Math.PI * progress);
      cover.style.transform = `matrix(${progress + horizontal.x / bounds.width * remaining}, ${horizontal.y / bounds.width * remaining}, ${vertical.x / bounds.height * remaining}, ${progress + vertical.y / bounds.height * remaining}, ${offsetX * remaining}, ${offsetY * remaining - lift})`;
    };
    paint();
    const tween = animateValue(motion, {
      progress: 1,
      duration: anchor ? MOTION_TIERS.medium.landmarkNudgeDuration : MOTION_TIERS.macro.overlayFadeDuration,
      ease: MOTION_TIERS.medium.easeOut,
      onUpdate: paint,
      onComplete: finish,
    });
    return () => {
      tween.kill();
      cover.style.transform = "";
      cover.style.opacity = "";
    };
  }, [origin, reducedMotion]);

  return (
    <div
      className="note-detail state-journal-overlay chasing50-cover-overlay"
      ref={overlayRef}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="chasing50-cover-dialog"
        style={coverStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Chasing 50 journal"
        onKeyDown={(event) => {
          const turnForward = event.key === "ArrowRight" &&
            !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
          if (event.key === "Escape" || turnForward) {
            event.preventDefault();
            if (!event.repeat) (event.key === "Escape" ? onClose : onOpen)();
          } else if (event.key === "Tab") {
            const first = event.shiftKey ? closeRef.current : coverRef.current;
            const last = event.shiftKey ? coverRef.current : closeRef.current;
            if (event.target === first) {
              event.preventDefault();
              last?.focus();
            }
          }
        }}
      >
        <button className="state-journal__close" type="button" ref={closeRef} onClick={onClose}>
          Close <span aria-hidden="true">×</span>
        </button>
        <button className="chasing50-cover" type="button" ref={coverRef} onClick={onOpen} aria-label="Open Chasing 50 journal">
          <CoverArtwork />
        </button>
      </div>
    </div>
  );
}

export function Chasing50Journal({
  origin,
  reducedMotion,
  onClose,
  onExploreMap,
}: {
  origin: Chasing50BookOrigin | null;
  reducedMotion: boolean;
  onClose: () => void;
  onExploreMap: () => void;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [turningCover, setTurningCover] = useState(false);
  const hasOpened = useRef(false);

  useLayoutEffect(() => {
    origin?.setLifted(true);
    return () => origin?.setLifted(false);
  }, [origin]);

  if (!open) {
    return (
      <CoverView
        origin={hasOpened.current ? null : origin}
        reducedMotion={reducedMotion}
        onClose={onClose}
        onOpen={() => {
          hasOpened.current = true;
          setTurningCover(!reducedMotion);
          setOpen(true);
        }}
      />
    );
  }

  return (
    <Chasing50IntroBook
      titleId={titleId}
      onClose={onClose}
      motionClass="motion-reduced"
      intro={{
        onExploreMap,
        onTurnBack: () => setOpen(false),
        openingCover: turningCover && !reducedMotion && (
          <div className="chasing50-cover-turn" style={coverStyle} aria-hidden="true" inert>
            <div className="chasing50-cover" onAnimationEnd={() => setTurningCover(false)}>
              <CoverArtwork decorative />
            </div>
          </div>
        ),
      }}
    />
  );
}
