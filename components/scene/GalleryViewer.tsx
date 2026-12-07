"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { MOTION_TIERS } from "@/config/sceneConfig";
import { animateValue } from "@/lib/animation";
import { CABIN_DISPLAY_GRIDS, type GalleryDetail, type GalleryFramedPrint, type GalleryPhoto } from "./cabinAssets";
import {
  GALLERY_CRT_ID, GALLERY_CRT_SCREEN, GALLERY_GRID_GAP, GALLERY_PRINT_INSET,
  galleryGridTiles, type GalleryMediaOrigin,
} from "./galleryPresentation";
import { fitLandmarkAnchor } from "./landmarkProjection";
import { OverlayCloseButton, OverlayFocusGuard, useOverlayDismiss } from "./overlayDismissal";

const VIDEO_ASPECT = 16 / 9;
const VIDEO_SCREEN_SCALE = VIDEO_ASPECT / (GALLERY_CRT_SCREEN[0] / GALLERY_CRT_SCREEN[1]);
const restingPose = { xx: 1, xy: 0, yx: 0, yy: 1, x: 0, y: 0 };
const restingViewer = { ...restingPose, progress: 1, opacity: 1, scrim: 1 };

const galleryMotion = {
  print: { rise: 13, open: 0.29, close: 0.25, ease: "power2.out" },
  frame: { rise: 5, open: 0.38, close: 0.31, ease: "power2.inOut" },
  video: { rise: 0, open: 0.29, close: 0.24, ease: "power2.out" },
} as const;

function GalleryFrame({ entry }: { entry: GalleryDetail }) {
  return (
    <div className="gallery-frame-insert" aria-hidden="true" style={{ "--gallery-grid-gap": `${100 * GALLERY_GRID_GAP}%` } as CSSProperties}>
      {galleryGridTiles(entry.id).map((tile) => (
        <div className="gallery-frame-cell" key={`${tile.row}-${tile.column}`}>
          <div className="gallery-frame-tile" style={{
            aspectRatio: tile.aspect,
            width: `${Math.min(1, tile.aspect) * 100}%`,
            backgroundImage: `url(${entry.imageSrc}), url(${entry.textureSrc})`,
            backgroundSize: `${100 / tile.width}% ${100 / tile.height}%`,
            backgroundPosition: `${100 * tile.left / (1 - tile.width)}% ${100 * tile.top / (1 - tile.height)}%`,
          }} />
        </div>
      ))}
    </div>
  );
}

function GalleryTurnablePrint({ entry, frame, backVisible, closing, reducedMotion }: {
  entry: GalleryDetail;
  frame: GalleryFramedPrint;
  backVisible: boolean;
  closing: boolean;
  reducedMotion: boolean;
}) {
  const [width, height] = frame.imageSize;
  const hasBackNote = frame.backNote.length > 0;
  return (
    <div
      className="gallery-artwork-stage"
      data-closing={closing || undefined}
      data-reduced-motion={reducedMotion || undefined}
      style={{ "--gallery-frame-border": `${100 * frame.border / frame.frameSize[0]}%` } as CSSProperties}
    >
      <div className="gallery-artwork-turn" data-back={backVisible || undefined}>
        <div className="gallery-artwork-side" aria-hidden={backVisible}>
          <div className="gallery-print-stack">
            <Image className="gallery-print-image" src={entry.textureSrc} alt="" width={width} height={height} unoptimized loading="eager" />
            <Image className="gallery-print-image" src={entry.imageSrc} alt={entry.title} width={width} height={height} sizes="(max-width: 460px) 90vw, 26rem" loading="eager" />
          </div>
        </div>
        <div className="gallery-artwork-side gallery-artwork-back" data-has-note={hasBackNote || undefined} inert={!backVisible}>
          <div className="gallery-artwork-backing">
            <div
              className="gallery-artwork-note"
              role={hasBackNote ? "region" : undefined}
              aria-label={hasBackNote ? `Note on ${entry.title}` : undefined}
              tabIndex={hasBackNote ? 0 : undefined}
            >
              {frame.backNote.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GalleryViewer({ entry, origin, closing, reducedMotion, onClose, onDismiss }: {
  entry: GalleryPhoto | GalleryDetail;
  origin: GalleryMediaOrigin | null;
  closing: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onDismiss: () => void;
}) {
  const framedPrint = "framedPrint" in entry ? entry.framedPrint : undefined;
  const videoEmbedUrl = "galleryVideoEmbedUrl" in entry ? entry.galleryVideoEmbedUrl : undefined;
  const videoPoster = "videoPoster" in entry ? entry.videoPoster : undefined;
  const isCrtVideo = Boolean(videoEmbedUrl) && entry.id === GALLERY_CRT_ID;
  const kind = videoEmbedUrl ? "video" : framedPrint ? "artwork"
    : CABIN_DISPLAY_GRIDS.some(({ id }) => id === entry.id) ? "frame" : "print";
  const aspect = videoEmbedUrl ? ("videoAspect" in entry ? entry.videoAspect : undefined) ?? VIDEO_ASPECT
    : framedPrint ? framedPrint.frameSize[0] / framedPrint.frameSize[1]
    : "size" in entry ? (entry.size[0] - 2 * GALLERY_PRINT_INSET) / (entry.size[1] - 2 * GALLERY_PRINT_INSET) : 1;
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef({ ...restingPose, progress: 0, opacity: 0, scrim: 0 });
  const started = useRef(false);
  const lifted = useRef(false);
  const [ready, setReady] = useState(false);
  const [playerLoaded, setPlayerLoaded] = useState(false);
  const [turnedOver, setTurnedOver] = useState(false);
  const backVisible = turnedOver && !closing;
  const { backdropProps, onDialogKeyDown } = useOverlayDismiss(onClose, dialogRef);

  useLayoutEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
    return () => origin?.setLifted(false);
  }, [origin]);

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const mount = mountRef.current;
    const face = faceRef.current;
    if (!overlay || !mount || !face) return;

    const motion = motionRef.current;
    const timing = galleryMotion[kind === "artwork" ? "frame" : kind];
    let tween: ReturnType<typeof animateValue> | undefined;

    function paint() {
      if (!overlay || !face) return;
      const lift = timing.rise * Math.sin(Math.PI * motion.progress);
      face.style.transform = `matrix(${motion.xx}, ${motion.xy}, ${motion.yx}, ${motion.yy}, ${motion.x}, ${motion.y - lift})`;
      face.style.opacity = String(motion.opacity);
      overlay.style.setProperty("--gallery-reveal", String(motion.scrim));
      if (kind === "video") {
        face.style.setProperty("--gallery-poster-scale", String(1 + (VIDEO_SCREEN_SCALE - 1) * (1 - motion.progress)));
      }
    }

    function finish() {
      if (!face) return;
      if (closing) {
        face.style.visibility = "hidden";
        origin?.setLifted(false);
        onDismiss();
      } else {
        face.style.transform = "";
        setReady(true);
      }
    }

    function open() {
      if (!mount) return;
      const bounds = mount.getBoundingClientRect();
      const anchor = bounds.width && bounds.height && (kind === "video" ? origin?.getAnchor() : origin?.initialAnchor);
      if (anchor) {
        origin?.setLifted(true);
        lifted.current = true;
      }
      if (reducedMotion) {
        started.current = true;
        Object.assign(motion, restingViewer);
        paint();
        finish();
        return;
      }
      if (!started.current) {
        started.current = true;
        Object.assign(motion, anchor ? { ...fitLandmarkAnchor(anchor, bounds), opacity: 1 } : restingPose);
      }
      paint();
      tween = animateValue(motion, {
        ...restingViewer,
        duration: anchor ? timing.open : MOTION_TIERS.macro.overlayFadeDuration,
        ease: timing.ease,
        onUpdate: paint,
        onComplete: finish,
      });
    }

    if (closing) {
      if (reducedMotion || !started.current) {
        finish();
      } else {
        const bounds = mount.getBoundingClientRect();
        const anchor = lifted.current && bounds.width && bounds.height && origin?.getAnchor();
        tween = animateValue(motion, {
          ...(anchor ? { ...fitLandmarkAnchor(anchor, bounds), progress: 0, opacity: 1 } : { opacity: 0 }),
          scrim: 0,
          duration: anchor ? timing.close : MOTION_TIERS.macro.overlayFadeDuration,
          ease: "power2.inOut",
          onUpdate: paint,
          onComplete: finish,
        });
      }
    } else {
      open();
    }

    return () => {
      tween?.kill();
    };
  }, [closing, kind, onDismiss, origin, reducedMotion]);

  const showingControls = ready && !closing;
  const mountPlayer = Boolean(videoEmbedUrl) && !closing && (ready || isCrtVideo);
  const showPlayer = showingControls && (!isCrtVideo || playerLoaded);
  return (
    <div className="note-detail gallery-media-overlay" ref={overlayRef} {...backdropProps}>
      <div
        className="gallery-object-viewer"
        data-kind={kind}
        data-ready={showingControls || undefined}
        style={{ "--gallery-aspect": aspect } as CSSProperties}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={entry.title}
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
      >
        <OverlayFocusGuard start />
        <OverlayCloseButton onClose={onClose} label="Close gallery media" />
        <div className="gallery-object-mount" ref={mountRef}>
          <div className="gallery-object-face" ref={faceRef}>
            {videoEmbedUrl ? (
              <>
                {videoPoster && !showPlayer && (
                  <Image className="gallery-screen-poster" src={videoPoster} alt="" width={256} height={144} unoptimized loading="eager" />
                )}
                {mountPlayer && (
                  <iframe
                    className="gallery-video-player"
                    src={isCrtVideo ? `${videoEmbedUrl}?autoplay=true` : videoEmbedUrl}
                    title={entry.title}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    onLoad={isCrtVideo ? () => setPlayerLoaded(true) : undefined}
                    style={showPlayer ? undefined : { visibility: "hidden", position: "absolute", inset: 0 }}
                  />
                )}
              </>
            ) : framedPrint ? (
              <GalleryTurnablePrint
                entry={entry}
                frame={framedPrint}
                backVisible={backVisible}
                closing={closing}
                reducedMotion={reducedMotion}
              />
            ) : kind === "frame" ? (
              <GalleryFrame entry={entry} />
            ) : (
              <div className="gallery-print-stack">
                <Image className="gallery-print-image" src={entry.textureSrc} alt="" width={256} height={Math.round(256 / aspect)} unoptimized loading="eager" />
                <Image className="gallery-print-image" src={entry.imageSrc} alt={entry.title} width={900} height={Math.round(900 / aspect)} sizes="(max-width: 720px) 95vw, 44rem" loading="eager" />
              </div>
            )}
          </div>
        </div>
        {framedPrint ? (
          <div className="gallery-object-caption gallery-artwork-controls" inert={!showingControls}>
            <button className="gallery-object-action" type="button" onClick={() => setTurnedOver((turned) => !turned)}>
              {backVisible ? "Show artwork" : "Turn over"}
            </button>
          </div>
        ) : kind !== "video" && (
          <div className="gallery-object-caption" inert={!showingControls}>
            <p>{entry.description}</p>
            {entry.descriptionList?.length ? (
              <details>
                <summary>Print titles</summary>
                <ol>{entry.descriptionList.map((item) => <li key={item}>{item}</li>)}</ol>
              </details>
            ) : null}
          </div>
        )}
        <OverlayFocusGuard />
      </div>
    </div>
  );
}
