"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import type { StateMedia, StateStory } from "./stateEntries";

type JournalPage =
  | { kind: "details" | "notes" }
  | { kind: "media"; item: StateMedia; lead?: boolean };

const narrowJournalQuery = "(max-width: 720px)";

function subscribeToJournalWidth(onChange: () => void) {
  const query = window.matchMedia(narrowJournalQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function isNarrowJournal() {
  return window.matchMedia(narrowJournalQuery).matches;
}

function isVideo(item: StateMedia) {
  return item.type === "video" || /\.(mov|mp4|webm)(?:[?#]|$)/i.test(item.src);
}

function isPortrait(item: StateMedia) {
  return Boolean(item.width && item.height && item.width < item.height);
}

function composePages(story: StateStory): JournalPage[] {
  const media: StateMedia[] = [...(story.media ?? (story.thumbnailSrc
    ? [{ src: story.thumbnailSrc, alt: story.thumbnailAlt ?? "" }]
    : []))];
  const photos = media.filter((item) => !isVideo(item));
  const lead = photos.find((item) => item.journalLead) ?? photos.find((item) => !isPortrait(item)) ?? photos[0];
  const pages: JournalPage[] = [];

  if (lead) {
    pages.push({ kind: "media", item: lead, lead: true });
    media.splice(media.indexOf(lead), 1);
  }
  pages.push({ kind: "details" });

  if (story.notes) {
    const portraitIndex = media.findIndex((item) => !isVideo(item) && isPortrait(item));
    if (portraitIndex !== -1) {
      const [portrait] = media.splice(portraitIndex, 1);
      pages.push({ kind: "media", item: portrait });
    }
    pages.push({ kind: "notes" });
  }

  return [...pages, ...media.map((item): JournalPage => ({ kind: "media", item }))];
}

function JournalStats({ entries, primary }: { entries: [string, string | undefined][]; primary?: boolean }) {
  const available = entries.filter(([, value]) => value);
  if (!available.length) return null;

  return (
    <dl className="state-journal__stats" data-primary={primary || undefined}>
      {available.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AscentDetails({ story, title }: { story: StateStory; title: string }) {
  return (
    <div className="state-journal__details">
      <div className="state-journal__location">
        <span>{story.name}</span>
        <span className="state-journal__status">Completed</span>
      </div>
      <h3>{title}</h3>
      <p className="state-journal__summary">{story.content}</p>
      <JournalStats primary entries={[
        ["Round trip distance", story.roundTripDistance],
        ["Elevation gain", story.elevationGain],
        ["Difficulty", story.difficulty],
      ]} />
      <JournalStats entries={[
        ["Date of ascent", story.ascentDate],
        ["Route", story.route],
        ["Martin Classification (Adjusted)", story.classification],
      ]} />
    </div>
  );
}

function attachVideo(video: HTMLVideoElement | null) {
  if (!video) return;
  video.focus({ preventScroll: true });
  return () => video.pause();
}

type MediaActions = {
  item: StateMedia;
  enlarged: boolean;
  onEnlarge: (trigger: HTMLButtonElement) => void;
};

function JournalVideo({ item, enlarged, onEnlarge }: MediaActions) {
  const [requested, setRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  const [intrinsicRatio, setIntrinsicRatio] = useState<number>();
  const ratio = intrinsicRatio ?? (item.width && item.height ? item.width / item.height : 16 / 9);
  const poster = item.posterSrc ?? item.thumbnailSrc;

  return (
    <figure className="state-journal__figure" data-journal-video>
      <div className="state-journal__clip" style={{ "--journal-clip-ratio": ratio } as CSSProperties}>
        {failed ? (
          <p role="status">This clip couldn’t be played.</p>
        ) : requested ? (
          <video
            ref={attachVideo}
            src={item.src}
            poster={poster}
            controls
            playsInline
            preload="metadata"
            aria-label={item.alt}
            onLoadedMetadata={({ currentTarget }) => {
              if (currentTarget.videoHeight) setIntrinsicRatio(currentTarget.videoWidth / currentTarget.videoHeight);
            }}
            onError={({ currentTarget }) => {
              if (document.activeElement === currentTarget) {
                currentTarget.closest<HTMLElement>(".state-journal__pages")?.focus({ preventScroll: true });
              }
              setFailed(true);
            }}
          >
            Your browser does not support this video format.
          </video>
        ) : (
          <button
            type="button"
            className="state-journal__play"
            aria-label={`Load video — ${item.alt}`}
            onClick={() => setRequested(true)}
          >
            {poster && <Image src={poster} alt="" fill sizes="(max-width: 720px) 90vw, 35rem" />}
            <span className="state-journal__play-label">Load video</span>
          </button>
        )}
      </div>
      <button
        type="button"
        className="state-journal__button state-journal__expand-video"
        aria-expanded={enlarged}
        onClick={(event) => onEnlarge(event.currentTarget)}
      >
        Enlarge video <span aria-hidden="true">↗</span>
      </button>
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
  );
}

function JournalPhoto({ item, enlarged, onEnlarge, lead }: MediaActions & { lead?: boolean }) {
  return (
    <figure className="state-journal__figure" data-lead={lead || undefined} data-portrait={isPortrait(item) || undefined}>
      <button
        type="button"
        className="state-journal__photo"
        aria-label={`${enlarged ? "Return to page" : "Enlarge photo"} — ${item.alt}`}
        aria-expanded={enlarged}
        onClick={(event) => onEnlarge(event.currentTarget)}
      >
        <Image
          src={item.src}
          alt={item.alt}
          width={item.width ?? 1200}
          height={item.height ?? 800}
          sizes={enlarged ? "(max-width: 720px) 90vw, 60rem" : "(max-width: 720px) 90vw, 32rem"}
          loading="eager"
        />
        <span className="state-journal__photo-icon" aria-hidden="true">{enlarged ? "↙" : "↗"}</span>
      </button>
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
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
  const backRef = useRef<HTMLButtonElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const returnToMedia = useRef<{ trigger: HTMLButtonElement; scrollTop: number } | null>(null);
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState<"next" | "previous">();
  const [enlargedPage, setEnlargedPage] = useState<number | null>(null);
  const narrow = useSyncExternalStore(subscribeToJournalWidth, isNarrowJournal, () => false);
  const mountainName = story.status === "complete" && story.mountainName;
  const title = mountainName || story.name;
  const pages = mountainName ? composePages(story) : [];
  const viewingPage = enlargedPage ?? page;
  const start = narrow ? viewingPage : viewingPage - viewingPage % 2;
  const pageCount = narrow ? 1 : 2;
  const end = Math.min(start + pageCount, pages.length);
  const enlarged = enlargedPage !== null;

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const scroller = pagesRef.current;
    if (!scroller) return;
    if (enlargedPage !== null) {
      scroller.scrollTop = 0;
      scroller.focus({ preventScroll: true });
    } else if (returnToMedia.current) {
      const { trigger, scrollTop } = returnToMedia.current;
      returnToMedia.current = null;
      scroller.scrollTop = scrollTop;
      (trigger.isConnected ? trigger : scroller).focus({ preventScroll: true });
    }
  }, [enlargedPage]);

  function collapseMedia() {
    if (enlargedPage === null) return;
    setPage(enlargedPage);
    setEnlargedPage(null);
  }

  function enlargeMedia(index: number, trigger: HTMLButtonElement) {
    if (enlargedPage === index) {
      collapseMedia();
      return;
    }
    returnToMedia.current = { trigger, scrollTop: pagesRef.current?.scrollTop ?? 0 };
    setTurn(undefined);
    setEnlargedPage(index);
  }

  function turnPage(direction: "next" | "previous") {
    const next = start + (direction === "next" ? pageCount : -pageCount);
    if (next < 0 || next >= pages.length) return;

    const scroller = pagesRef.current;
    if (scroller) {
      scroller.scrollTop = 0;
      if (scroller.contains(document.activeElement) || document.activeElement === backRef.current) {
        scroller.focus({ preventScroll: true });
      }
    }
    returnToMedia.current = null;
    setEnlargedPage(null);
    setPage(next);
    setTurn(direction);
  }

  const pageLabel = enlargedPage !== null || end - start === 1
    ? `Page ${(enlargedPage ?? start) + 1}`
    : `Pages ${start + 1}–${end}`;

  return (
    <div
      className={`note-detail state-journal-overlay ${motionClass}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="state-journal"
        data-incomplete={!mountainName || undefined}
        data-enlarged={enlarged || undefined}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.defaultPrevented) return;
          if (event.key === "Escape") {
            event.preventDefault();
            if (enlarged) collapseMedia();
            else onClose();
            return;
          }

          const firstControl = backRef.current ?? closeRef.current;
          if (event.key === "Tab" && event.shiftKey && (event.target === event.currentTarget || event.target === firstControl)) {
            event.preventDefault();
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button, video[controls], .state-journal__pages"));
            controls.reverse().find((control) => control.getClientRects().length > 0)?.focus();
            return;
          }

          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          if (event.target instanceof Element && event.target.closest("[data-journal-video]")) return;
          if (pages.length > 1) {
            event.preventDefault();
            turnPage(event.key === "ArrowRight" ? "next" : "previous");
          }
        }}
      >
        <header className="state-journal__toolbar">
          <div className="state-journal__identity">
            <span>Chasing 50</span>
            <h2 id={titleId}>{title}</h2>
          </div>
          <div className="state-journal__toolbar-actions">
            {enlarged && <button className="state-journal__button" ref={backRef} type="button" onClick={collapseMedia}>Back to journal</button>}
            <button className="state-journal__button" ref={closeRef} type="button" onClick={onClose}>Close <span aria-hidden="true">×</span></button>
          </div>
        </header>

        <div className="state-journal__pages" ref={pagesRef} tabIndex={0} role="region" aria-label="Journal pages">
          {mountainName ? (
            <div className="state-journal__spread" data-turn={turn}>
              {pages.slice(start, end).map((entry, index) => {
                const pageNumber = start + index;
                if (enlargedPage !== null && enlargedPage !== pageNumber) return null;

                const mediaActions = { enlarged, onEnlarge: (trigger: HTMLButtonElement) => enlargeMedia(pageNumber, trigger) };
                return (
                  <div className="state-journal__page" key={pageNumber}>
                    {entry.kind === "details" && <AscentDetails story={story} title={title} />}
                    {entry.kind === "notes" && (
                      <div className="state-journal__notes">
                        <h3>Notes</h3>
                        <p>{story.notes}</p>
                      </div>
                    )}
                    {entry.kind === "media" && (isVideo(entry.item)
                      ? <JournalVideo item={entry.item} {...mediaActions} />
                      : <JournalPhoto item={entry.item} lead={entry.lead} {...mediaActions} />)}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="state-journal__incomplete">
              <span className="state-journal__abbreviation" aria-hidden="true">{story.abbreviation}</span>
              <h3>{story.name}</h3>
              <p className="state-journal__status">Incomplete</p>
              <p>{story.content}</p>
            </div>
          )}
        </div>

        {pages.length > 1 && (
          <nav className="state-journal__navigation" aria-label="Turn journal pages">
            <button className="state-journal__button" type="button" aria-disabled={start === 0} onClick={() => turnPage("previous")}>
              <span aria-hidden="true">←</span> Previous
            </button>
            <span className="state-journal__indicator" aria-live="polite">{pageLabel} of {pages.length}</span>
            <button className="state-journal__button" type="button" aria-disabled={end === pages.length} onClick={() => turnPage("next")}>
              Next <span aria-hidden="true">→</span>
            </button>
          </nav>
        )}

        {/* Allow the browser to tab through native video controls before wrapping. */}
        <span className="state-journal__focus-end" tabIndex={0} onFocus={() => (backRef.current ?? closeRef.current)?.focus()} />
      </div>
    </div>
  );
}
