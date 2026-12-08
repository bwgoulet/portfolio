"use client";

import Image from "next/image";
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { MathUtils } from "three";
import { animateValue } from "@/lib/animation";
import { DetailMetadata } from "./DetailMetadata";
import { OverlayCloseButton, useOverlayDismiss } from "./overlayDismissal";
import { describeProjectMedal, type ProjectNote } from "./projectNotes";
import { projectMarkerTransform, type ProjectMarkerView } from "./projectMarkerMotion";
import { createTrailMarkerFaces, type ProjectMarkerOrigin } from "./projectTrailMarker";

// The simple portfolio cards use text links.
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
      <Image
        src={project.detailImageSrc}
        alt={`${project.title} project image`}
        width={width}
        height={height}
        sizes={inSheet ? "(max-width: 740px) 90vw, 68rem" : "(max-width: 760px) 90vw, 36rem"}
        loading={inSheet ? "eager" : undefined}
      />
    </figure>
  );
}

const RIM_SEGMENTS = Array.from({ length: 48 }, (_, index) => index * 360 / 48);

const READING_VIEWS = [
  { id: "details", label: "Project Details" },
  { id: "relevance", label: "Personal Relevance" },
] as const;

type ReadingView = typeof READING_VIEWS[number]["id"];

function ProjectMarkerDetails({ id, project, view, onSelect, firstTabRef }: {
  id: string;
  project: ProjectNote;
  view: ReadingView;
  onSelect: (view: ReadingView) => void;
  firstTabRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="project-marker__reading-well" id={id}>
      <div className="project-marker__reading-layout">
        <div className="project-marker__tabs" role="tablist" aria-label="Project information">
          {READING_VIEWS.map(({ id: name, label }, index) => (
            <button
              key={name}
              ref={index === 0 ? firstTabRef : undefined}
              id={`${id}-${name}-tab`}
              role="tab"
              type="button"
              aria-selected={view === name}
              aria-controls={`${id}-${name}`}
              tabIndex={view === name ? 0 : -1}
              onClick={() => onSelect(name)}
              onKeyDown={(event) => {
                const { key } = event;
                if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
                event.preventDefault();
                const next = key === "Home" ? 0 : key === "End" ? READING_VIEWS.length - 1 : 1 - index;
                onSelect(READING_VIEWS[next].id);
                event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {READING_VIEWS.map(({ id: name }) => (
          <section
            key={name}
            className="project-marker__reading"
            id={`${id}-${name}`}
            role="tabpanel"
            aria-labelledby={`${id}-${name}-tab`}
            hidden={view !== name}
            tabIndex={0}
          >
            {name === "details"
              ? <ul>{project.bullets?.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
              : <p>{project.whyItMattered}</p>}
          </section>
        ))}
      </div>
    </div>
  );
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
  origin: ProjectMarkerOrigin | null;
  titleId: string;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const positionerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const frontMetalRef = useRef<HTMLCanvasElement>(null);
  const backMetalRef = useRef<HTMLCanvasElement>(null);
  const stampRef = useRef<HTMLCanvasElement>(null);
  const nameRef = useRef<HTMLCanvasElement>(null);
  const medalRef = useRef<HTMLCanvasElement>(null);
  const flipDetailsRef = useRef<HTMLButtonElement>(null);
  const detailsTabRef = useRef<HTMLButtonElement>(null);
  const focusAfterFlip = useRef(false);
  const cancelFlipRef = useRef<(() => void) | null>(null);
  const motion = useRef({ pickup: 0, turn: 0 });
  const layout = useRef<{ bounds: DOMRect; view: ProjectMarkerView | null } | null>(null);
  const [ready, setReady] = useState(false);
  const [back, setBack] = useState(false);
  const [turning, setTurning] = useState(false);
  const [readingView, setReadingView] = useState<ReadingView>("details");
  const { backdropProps } = useOverlayDismiss(onClose, sheetRef);
  const frontActive = ready && !back && !turning && !closing;
  const backActive = ready && back && !turning && !closing;
  const detailsId = `${titleId}-details`;
  const awardDescription = project.medal && describeProjectMedal(project.medal);

  const paint = useCallback(() => {
    const sheet = sheetRef.current;
    const disc = discRef.current;
    const scrim = scrimRef.current;
    if (!sheet || !disc || !scrim) return false;

    const { pickup, turn } = motion.current;
    const placement = layout.current;
    const transform = placement?.view && placement.bounds.width
      ? projectMarkerTransform(placement.view, placement.bounds, pickup)
      : null;
    // An unusable camera pose falls straight through to the readable, centered marker.
    const visiblePickup = transform ? pickup : 1;
    const reveal = MathUtils.smoothstep(visiblePickup, 0.64, 1);
    sheet.style.transform = transform ?? "";
    sheet.style.setProperty("--marker-stamp-scale", String(1 - 0.52 * reveal));
    sheet.style.setProperty("--marker-name-scale", String(1 - 0.32 * reveal));
    sheet.style.setProperty("--marker-name-offset", `${-12.8 * reveal}%`);
    sheet.style.setProperty("--marker-content", String(MathUtils.smoothstep(reveal, 0.72, 1)));
    disc.style.transform = `rotateY(${turn}deg)`;
    scrim.style.opacity = String(visiblePickup);
    return Boolean(transform);
  }, []);

  const measure = useCallback(() => {
    const positioner = positionerRef.current;
    let view: ProjectMarkerView | null = null;
    try {
      view = origin?.getView() ?? null;
    } catch {
      // The reading view can open even when the scene camera is unavailable.
    }
    layout.current = positioner ? { bounds: positioner.getBoundingClientRect(), view } : null;
    paint();
  }, [origin, paint]);

  useLayoutEffect(() => {
    const faces = origin ?? createTrailMarkerFaces(project.id, project.title, project.medal);
    for (const canvas of [frontMetalRef.current, backMetalRef.current]) {
      canvas?.getContext("2d")?.drawImage(faces.finish, 0, 0);
    }
    stampRef.current?.getContext("2d")?.drawImage(faces.stamp, 0, 0);
    nameRef.current?.getContext("2d")?.drawImage(faces.name, 0, 0);
    if (faces.medal) medalRef.current?.getContext("2d")?.drawImage(faces.medal, 0, 0);
    sheetRef.current?.focus({ preventScroll: true });
    origin?.setLifted(true);
    return () => origin?.setLifted(false);
  }, [origin, project.id, project.medal, project.title]);

  useLayoutEffect(() => {
    const positioner = positionerRef.current;
    if (!positioner) return;
    measure();
    let frame = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(scheduleMeasure);
    resize.observe(positioner);
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [measure]);

  useLayoutEffect(() => {
    let movement: ReturnType<typeof animateValue> | undefined;
    let finished = false;
    const pickup = closing ? 0 : 1;
    const finish = () => {
      if (finished) return;
      finished = true;
      movement?.kill();
      motion.current.pickup = pickup;
      if (closing) motion.current.turn = 0;
      paint();
      if (closing) {
        if (sheetRef.current) sheetRef.current.style.visibility = "hidden";
        origin?.setLifted(false);
        onDismiss();
      } else {
        setReady(true);
      }
    };

    if (closing) {
      cancelFlipRef.current?.();
      // Always put the engraved face back on top before settling onto the stump.
      focusAfterFlip.current = false;
      measure();
    } else if (sheetRef.current?.style.visibility === "hidden") {
      // A click on the same knot can reopen a marker while it is returning.
      sheetRef.current.style.visibility = "";
      sheetRef.current.focus({ preventScroll: true });
      setBack(false);
      setTurning(false);
      setReady(false);
    }

    if (reducedMotion || !paint()) {
      finish();
      return;
    }

    const travelDuration = closing ? 0.38 : 0.46;
    const turnDuration = closing && motion.current.turn ? 0.23 : 0;
    // If the animation driver stops ticking, finish the pickup or return on time.
    const deadline = window.setTimeout(finish, (travelDuration + turnDuration) * 1000 + 100);
    const settle = () => {
      window.clearTimeout(deadline);
      finish();
    };

    function move(key: "pickup" | "turn", value: number, duration: number, onComplete: () => void) {
      if (finished) return;
      try {
        movement = animateValue(motion.current, {
          [key]: value,
          duration,
          ease: "power2.inOut",
          onUpdate: () => { if (!paint()) settle(); },
          onComplete,
        });
      } catch {
        settle();
      }
    }

    const travel = () => move("pickup", pickup, travelDuration, settle);
    if (turnDuration) {
      move("turn", 0, turnDuration, travel);
    } else {
      travel();
    }
    return () => {
      finished = true;
      window.clearTimeout(deadline);
      movement?.kill();
    };
  }, [closing, measure, onDismiss, origin, paint, reducedMotion]);

  useLayoutEffect(() => () => { cancelFlipRef.current?.(); }, []);

  useLayoutEffect(() => {
    if (!ready || turning || closing || !focusAfterFlip.current) return;
    focusAfterFlip.current = false;
    (back ? detailsTabRef.current : flipDetailsRef.current)?.focus({ preventScroll: true });
  }, [back, closing, ready, turning]);

  function flip() {
    if (!ready || turning || closing) return;
    const nextBack = !back;
    focusAfterFlip.current = true;
    sheetRef.current?.focus({ preventScroll: true });
    setBack(nextBack);
    if (nextBack) setReadingView("details");
    const turn = nextBack ? 180 : 0;
    if (reducedMotion) {
      motion.current.turn = turn;
      paint();
      return;
    }
    setTurning(true);
    const finish = () => {
      cancelFlipRef.current?.();
      motion.current.turn = turn;
      paint();
      setTurning(false);
    };
    const duration = 0.43;
    const deadline = window.setTimeout(finish, duration * 1000 + 100);
    let tween: ReturnType<typeof animateValue> | undefined;
    cancelFlipRef.current = () => {
      window.clearTimeout(deadline);
      tween?.kill();
      cancelFlipRef.current = null;
    };
    try {
      tween = animateValue(motion.current, {
        turn,
        duration,
        ease: "power2.inOut",
        onUpdate: () => { paint(); },
        onComplete: finish,
      });
    } catch {
      finish();
    }
  }

  return (
    <div className="project-sheet-overlay" {...backdropProps}>
      <div className="project-sheet-scrim" ref={scrimRef} aria-hidden="true" />
      <div className="project-sheet-positioner" ref={positionerRef}>
        <div className="project-sheet" ref={sheetRef} tabIndex={-1} data-picking-up={!ready || undefined}>
          <h2 className="project-marker__title" id={titleId}>{project.title}</h2>
          <OverlayCloseButton onClose={onClose} />
          <div className="project-marker__disc" ref={discRef}>
            <div className="project-marker__rim" aria-hidden="true">
              {RIM_SEGMENTS.map((angle) => (
                <span key={angle} style={{ "--rim-angle": `${angle}deg` } as CSSProperties} />
              ))}
            </div>
            {/* The disc surface still catches the pointer while its controls are inert. */}
            <div className="project-marker__face project-marker__front">
              <div className="project-marker__face-content" inert={!frontActive}>
                <canvas className="project-marker__metal" ref={frontMetalRef} width={512} height={512} aria-hidden="true" />
                <canvas className="project-marker__stamp" ref={stampRef} width={512} height={512} aria-hidden="true" />
                <canvas className="project-marker__name" ref={nameRef} width={512} height={512} aria-hidden="true" />
                {awardDescription && (
                  <>
                    <canvas className="project-marker__medal" ref={medalRef} width={512} height={512} aria-hidden="true" />
                    <div className="project-marker__award" role="img" tabIndex={0} aria-label={awardDescription}>
                      <span className="project-award-label" aria-hidden="true">{awardDescription}</span>
                    </div>
                  </>
                )}
                <div className="project-marker__overview">
                  <div className="project-marker__metadata">
                    <DetailMetadata date={project.resumeDate} location={project.detail} links={project.links} inProjectMarker />
                    {project.resumeMeta && <p>{project.resumeMeta}</p>}
                  </div>
                  {project.detailImageSrc && (
                    <div className="project-marker__thumbnail">
                      <ProjectVisual project={project} inSheet />
                    </div>
                  )}
                </div>
                <button
                  className="project-marker__flip"
                  type="button"
                  ref={flipDetailsRef}
                  aria-controls={detailsId}
                  onClick={flip}
                >
                  Flip for details
                </button>
              </div>
            </div>
            <div className="project-marker__face project-marker__back">
              <div className="project-marker__face-content" inert={!backActive}>
                <canvas className="project-marker__metal" ref={backMetalRef} width={512} height={512} aria-hidden="true" />
                <ProjectMarkerDetails
                  id={detailsId}
                  project={project}
                  view={readingView}
                  onSelect={setReadingView}
                  firstTabRef={detailsTabRef}
                />
                <button className="project-marker__flip" type="button" onClick={flip}>
                  Flip to overview
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
