"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { MOTION_TIERS } from "@/config/sceneConfig";
import { animateValue } from "@/lib/animation";
import type { BillboardNoteOrigin, NoteAnchor } from "./Billboard";
import type { ProjectNote } from "./projectNotes";

export function ProjectLinks({ project }: { project: ProjectNote }) {
  if (!project.liveUrl && !project.sourceUrl) return null;

  return (
    <div className="project-links">
      {project.liveUrl && <a href={project.liveUrl} target="_blank" rel="noreferrer">Live site <span aria-hidden="true">↗</span></a>}
      {project.sourceUrl && <a href={project.sourceUrl} target="_blank" rel="noreferrer">Source code <span aria-hidden="true">↗</span></a>}
    </div>
  );
}

export function ProjectVisual({ project, inSheet }: { project: ProjectNote; inSheet?: boolean }) {
  if (!project.detailImageSrc) return null;
  const [width, height] = project.detailImageSize ?? [720, 380];
  const imageSize = { "--project-image-width": `${width}px`, "--project-image-ratio": width / height } as CSSProperties;

  return (
    <figure className="project-visual" style={imageSize}>
      <a href={project.detailImageSrc} target="_blank" rel="noreferrer" aria-label={`View full-size image of ${project.title}`}>
        <span className="project-visual__image">
          <Image
            src={project.detailImageSrc}
            alt={`${project.title} project image`}
            width={width}
            height={height}
            sizes={inSheet ? "(max-width: 740px) 90vw, 68rem" : "(max-width: 760px) 90vw, 36rem"}
            loading={inSheet ? "eager" : undefined}
          />
        </span>
        <span className="project-visual__full-size" aria-hidden="true">Full size ↗</span>
      </a>
    </figure>
  );
}

const restingMatrix = { xx: 1, xy: 0, yx: 0, yy: 1, x: 0, y: 0 };
const restingSheet = { ...restingMatrix, detail: 1, opacity: 1, scrim: 1 };

function noteMatrix(anchor: NoteAnchor, bounds: DOMRect) {
  const [topLeft, topRight, bottomLeft, bottomRight] = anchor;
  // Average opposite edges to fit the projected paper with a CSS affine transform.
  const widthX = (topRight.x - topLeft.x + bottomRight.x - bottomLeft.x) / 2;
  const widthY = (topRight.y - topLeft.y + bottomRight.y - bottomLeft.y) / 2;
  const heightX = (bottomLeft.x - topLeft.x + bottomRight.x - topRight.x) / 2;
  const heightY = (bottomLeft.y - topLeft.y + bottomRight.y - topRight.y) / 2;
  const centerX = (topLeft.x + topRight.x + bottomLeft.x + bottomRight.x) / 4;
  const centerY = (topLeft.y + topRight.y + bottomLeft.y + bottomRight.y) / 4;

  return {
    xx: widthX / bounds.width,
    xy: widthY / bounds.width,
    yx: heightX / bounds.height,
    yy: heightY / bounds.height,
    x: centerX - (widthX + heightX) / 2 - bounds.left,
    y: centerY - (widthY + heightY) / 2 - bounds.top,
  };
}

export function ProjectSheet({
  project,
  origin,
  titleId,
  closing,
  reducedMotion,
  onClose,
  onDismiss,
}: {
  project: ProjectNote;
  origin: BillboardNoteOrigin | null;
  titleId: string;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const positionerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const motionRef = useRef({ ...restingSheet });
  const hasStarted = useRef(false);
  const [imageWidth, imageHeight] = project.detailImageSize ?? [];
  const splitVisual = Boolean(imageWidth && imageHeight && imageWidth / imageHeight < 1.8);
  const hasBullets = Boolean(project.bullets?.length);

  useLayoutEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    origin?.setLifted(true);
    return () => origin?.setLifted(false);
  }, [origin]);

  useLayoutEffect(() => {
    const bounds = positionerRef.current?.getBoundingClientRect();
    const sheet = sheetRef.current;
    const scrim = scrimRef.current;
    const face = faceRef.current;
    if (!bounds?.width || !bounds.height || !sheet || !scrim || !face) {
      if (closing) onDismiss();
      return;
    }

    const motion = motionRef.current;
    const paint = () => {
      const lift = 12 * Math.sin(Math.PI * motion.detail);
      sheet.style.transform = `matrix(${motion.xx}, ${motion.xy}, ${motion.yx}, ${motion.yy}, ${motion.x}, ${motion.y - lift})`;
      sheet.style.opacity = String(motion.opacity);
      scrim.style.opacity = String(motion.scrim);
      // Keep the pinned preview visible through the first part of the lift.
      face.style.opacity = String(1 - Math.max(0, Math.min(1, (motion.detail - 0.18) / 0.68)));
    };
    const finish = () => {
      if (closing) {
        sheet.style.visibility = "hidden";
        origin?.setLifted(false);
        onDismiss();
      } else {
        sheet.style.transform = "";
      }
    };

    if (reducedMotion) {
      hasStarted.current = true;
      Object.assign(motion, restingSheet);
      paint();
      finish();
      return;
    }

    const anchor = closing ? origin?.getAnchor() : origin?.initialAnchor;
    const matrix = anchor ? noteMatrix(anchor, bounds) : null;
    face.style.transform = `scale(${bounds.width / face.offsetWidth}, ${bounds.height / face.offsetHeight})`;
    if (!hasStarted.current) {
      hasStarted.current = true;
      Object.assign(motion, matrix
        ? { ...matrix, detail: 0, opacity: 1, scrim: 0 }
        : { ...restingSheet, opacity: 0, scrim: 0 });
    }
    paint();

    const destination = closing
      ? matrix ? { ...matrix, detail: 0, opacity: 1, scrim: 0 } : { opacity: 0, scrim: 0 }
      : restingSheet;
    const duration = matrix
      ? closing ? MOTION_TIERS.medium.landmarkResetDuration : MOTION_TIERS.medium.landmarkNudgeDuration
      : MOTION_TIERS.macro.overlayFadeDuration;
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
      className="project-sheet-overlay"
      onClick={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <div className="project-sheet-scrim" ref={scrimRef} aria-hidden="true" />
      <div className="project-sheet-positioner" ref={positionerRef} data-text-only={!project.detailImageSrc || undefined}>
        <div
          className="project-sheet"
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onClose();
            } else if (event.key === "Tab" && event.shiftKey && event.target === closeRef.current) {
              event.preventDefault();
              const controls = event.currentTarget.querySelectorAll<HTMLElement>(".project-sheet__body, a[href]");
              controls[controls.length - 1]?.focus();
            }
          }}
        >
          <div className="project-sheet__toolbar">
            <button type="button" className="project-sheet__close" ref={closeRef} onClick={onClose}>
              Close <span aria-hidden="true">×</span>
            </button>
          </div>
          <div className="project-sheet__body" tabIndex={0} role="region" aria-label="Project sheet">
            <div className="project-sheet__intro" data-split-visual={splitVisual || undefined}>
              <header>
                <h2 id={titleId}>{project.title}</h2>
                <p className="project-sheet__summary">{project.detail}</p>
                {project.resumeMeta && <p className="project-sheet__meta">{project.resumeMeta}</p>}
                {project.resumeDate && <p className="project-sheet__meta">{project.resumeDate}</p>}
                <ProjectLinks project={project} />
              </header>
              <ProjectVisual project={project} inSheet />
            </div>
            {(hasBullets || project.whyItMattered) && (
              <div className="project-sheet__writing" data-columns={(hasBullets && project.whyItMattered) ? true : undefined}>
                {hasBullets && (
                  <section>
                    <h3>Project details</h3>
                    <ul>{project.bullets?.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
                  </section>
                )}
                {project.whyItMattered && (
                  <section>
                    <h3>Personal Relevance</h3>
                    <p>{project.whyItMattered}</p>
                  </section>
                )}
              </div>
            )}
          </div>
          <div
            className="project-sheet__note-face"
            ref={faceRef}
            aria-hidden="true"
            style={{ "--project-note-color": project.color } as CSSProperties}
          >
            {origin?.preview && (
              <Image
                src={origin.preview.src}
                alt=""
                width={origin.preview.width}
                height={origin.preview.height}
                loading="eager"
                unoptimized
              />
            )}
          </div>
          <span className="project-sheet__focus-end" tabIndex={0} onFocus={() => closeRef.current?.focus()} />
        </div>
      </div>
    </div>
  );
}
