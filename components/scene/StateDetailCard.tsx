"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { StateMedia, StateStory } from "./stateEntries";

function isVideo(item: StateMedia) {
  return item.type === "video" || /\.(mov|mp4|webm)(?:[?#]|$)/i.test(item.src);
}

function pauseOnDetach(video: HTMLVideoElement | null) {
  if (video) return () => video.pause();
}

function GalleryVideo({ item }: { item: StateMedia }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <p className="state-gallery__error" role="status">This clip couldn’t be played.</p>;
  }

  return (
    <video
      ref={pauseOnDetach}
      src={item.src}
      poster={item.posterSrc ?? item.thumbnailSrc}
      controls
      playsInline
      preload="metadata"
      aria-label={item.alt}
      onError={(event) => {
        const video = event.currentTarget;
        if (document.activeElement === video) {
          video.closest<HTMLElement>(".state-detail-card__body")?.focus({ preventScroll: true });
        }
        setFailed(true);
      }}
    >
      Your browser does not support this video format.
    </video>
  );
}

function StateMediaGallery({ media, title }: { media: StateMedia[]; title: string }) {
  const [mediaIndex, setMediaIndex] = useState(0);
  const thumbnailsRef = useRef<HTMLElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const item = media[mediaIndex];
  const offsetIndex = (index: number, offset: number) => (index + offset + media.length) % media.length;

  return (
    <div className="state-gallery" role="group" aria-label={`${title} media gallery`}>
      <div className="state-gallery__frame">
        {isVideo(item) ? (
          <GalleryVideo key={mediaIndex} item={item} />
        ) : (
          <div
            className="state-gallery__photo"
            onPointerDown={(event) => {
              if (event.pointerType !== "touch") return;
              swipeStart.current = event.isPrimary && media.length > 1
                ? { x: event.clientX, y: event.clientY }
                : null;
            }}
            onPointerUp={(event) => {
              const start = swipeStart.current;
              swipeStart.current = null;
              if (!start || !event.isPrimary || event.pointerType !== "touch") return;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                setMediaIndex(offsetIndex(mediaIndex, dx < 0 ? 1 : -1));
              }
            }}
            onPointerCancel={() => { swipeStart.current = null; }}
          >
            <Image
              src={item.src}
              alt={item.alt}
              fill
              sizes="(max-width: 48rem) 92vw, 42rem"
              loading="eager"
              draggable={false}
            />
          </div>
        )}
      </div>

      {media.length > 1 && (
        <nav className="state-gallery__thumbnails" aria-label="Choose media" ref={thumbnailsRef}>
          {media.map((entry, index) => {
            const video = isVideo(entry);
            const thumbnail = entry.thumbnailSrc ?? (video ? entry.posterSrc : entry.src);

            return (
              <button
                className="state-gallery__thumbnail"
                key={`${entry.src}-${index}`}
                type="button"
                aria-label={`Show ${video ? "clip" : "photo"} ${index + 1} of ${media.length} – ${entry.alt}`}
                aria-current={index === mediaIndex ? "true" : undefined}
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setMediaIndex(index);
                }}
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const nextIndex = offsetIndex(index, event.key === "ArrowLeft" ? -1 : 1);
                  setMediaIndex(nextIndex);
                  thumbnailsRef.current?.querySelectorAll("button")[nextIndex]?.focus();
                }}
              >
                {thumbnail && <Image src={thumbnail} alt="" fill sizes="68px" />}
                {video && <span className="state-gallery__play" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}

function StateJournal({ story, title }: { story: StateStory; title: string }) {
  const media = story.media ?? (story.thumbnailSrc ? [{ src: story.thumbnailSrc, alt: story.thumbnailAlt ?? "" }] : []);
  const statGroups = [
    {
      className: "state-detail-card__stats--primary",
      entries: [
        ["Round trip distance", story.roundTripDistance],
        ["Elevation gain", story.elevationGain],
        ["Difficulty", story.difficulty],
      ],
    },
    {
      className: "state-detail-card__stats--secondary",
      entries: [
        ["Route", story.route],
        ["Date of ascent", story.ascentDate],
        ["Martin Classification (Adjusted)", story.classification],
      ],
    },
  ];

  return (
    <>
      {media.length > 0 && <StateMediaGallery media={media} title={title} />}
      {statGroups.map(({ className, entries }) => {
        const available = entries.filter(([, value]) => value);
        if (!available.length) return null;

        return (
          <dl className={`state-detail-card__stats ${className}`} key={className}>
            {available.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        );
      })}
      <section className="state-detail-card__notes">
        <h3>Notes</h3>
        <p>{story.notes ?? story.content}</p>
      </section>
    </>
  );
}

export function StateDetailCard({
  story,
  titleId,
  onClose,
  motionClass = "anim-enter",
}: {
  story: StateStory;
  titleId: string;
  onClose: () => void;
  motionClass?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const mountainName = story.status === "complete" && story.mountainName;
  const title = mountainName || story.name;

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className={`note-detail state-detail-overlay ${motionClass}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="state-detail-card"
        data-incomplete={!mountainName || undefined}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.defaultPrevented) return;
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
            return;
          }
          const atStart = event.target === event.currentTarget || event.target === closeRef.current;
          if (event.key !== "Tab" || !event.shiftKey || !atStart) return;

          event.preventDefault();
          const controls = bodyRef.current?.querySelectorAll<HTMLElement>("button, video[controls]");
          (controls?.[controls.length - 1] ?? bodyRef.current)?.focus();
        }}
      >
        <div className="state-detail-card__toolbar">
          <div className="state-detail-card__meta">
            {mountainName && <span className="state-detail-card__state">{story.name}</span>}
            <span className="state-detail-card__status">{mountainName ? "Completed" : "Incomplete"}</span>
          </div>
          <button className="state-detail-card__close" ref={closeRef} type="button" onClick={onClose}>
            Close <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="state-detail-card__body" ref={bodyRef} tabIndex={0} role="region" aria-labelledby={titleId}>
          {!mountainName && <div className="state-detail-card__badge" aria-hidden="true">{story.abbreviation}</div>}
          <h2 id={titleId}>{title}</h2>
          {mountainName ? <StateJournal key={story.id} story={story} title={title} /> : <p>{story.content}</p>}
        </div>
        {/* Let native video controls finish handling Tab before wrapping focus. */}
        <span className="state-detail-card__focus-end" tabIndex={0} onFocus={() => closeRef.current?.focus()} />
      </div>
    </div>
  );
}
