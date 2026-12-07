"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import { CHASING50_INTRO, CHASING50_TITLE } from "./chasing50Cover";
import type { StateMedia, StateStory } from "./stateEntries";
import { JournalMapPreview } from "./UnitedStatesMap";

type JournalPage =
  | { kind: "details" }
  | { kind: "notes"; clip?: StateMedia }
  | { kind: "media"; item: StateMedia; lead?: boolean; supporting?: StateMedia }
  | { kind: "intro" }
  | { kind: "map" };

type PageDirection = "next" | "previous";
type PageTurn = {
  direction: PageDirection;
  outgoing: JournalPage;
  height: number;
  scrollTop: number;
  scrollbar: number;
};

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
    media.splice(media.indexOf(lead), 1);
    const supportingIndex = isPortrait(lead) ? -1 : media.findIndex((item) => !isVideo(item) && !isPortrait(item));
    const supporting = supportingIndex === -1 ? undefined : media.splice(supportingIndex, 1)[0];
    pages.push({ kind: "media", item: lead, lead: true, supporting });
  }
  pages.push({ kind: "details" });

  if (story.notes) {
    const portraitIndex = media.findIndex((item) => !isVideo(item) && isPortrait(item));
    if (portraitIndex !== -1) {
      const [portrait] = media.splice(portraitIndex, 1);
      pages.push({ kind: "media", item: portrait });
    }
    const clipIndex = media.findIndex(isVideo);
    const clip = clipIndex === -1 ? undefined : media.splice(clipIndex, 1)[0];
    pages.push({ kind: "notes", clip });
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

type OpenMedia = (item: StateMedia, trigger: HTMLButtonElement) => void;

function JournalMedia({ item, onOpen, mount }: { item: StateMedia; onOpen?: OpenMedia; mount?: "lead" | "supporting" }) {
  const video = isVideo(item);
  const preview = video ? item.posterSrc ?? item.thumbnailSrc : item.src;
  const ratio = item.width && item.height ? item.width / item.height : 16 / 9;

  return (
    <figure
      className="state-journal__figure"
      data-mount={mount}
      data-portrait={isPortrait(item) || undefined}
      data-video={video || undefined}
      style={{ "--journal-print-ratio": ratio } as CSSProperties}
    >
      <button
        type="button"
        className="state-journal__print"
        aria-label={`${video ? "Open video" : "Enlarge photo"} — ${item.alt}`}
        aria-haspopup={onOpen ? "dialog" : undefined}
        tabIndex={onOpen ? undefined : -1}
        onClick={(event) => onOpen?.(item, event.currentTarget)}
      >
        <span className="state-journal__print-image">
          {preview && (
            <Image
              src={preview}
              alt={item.alt}
              width={item.width ?? 1200}
              height={item.height ?? 800}
              sizes={mount === "lead" ? "(max-width: 720px) 85vw, 32rem" : "(max-width: 720px) 75vw, 21rem"}
              loading="eager"
            />
          )}
          <span className="state-journal__media-mark" aria-hidden="true">{video ? "▶" : "↗"}</span>
        </span>
      </button>
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
  );
}

function JournalPageContents({
  entry,
  story,
  title,
  onOpen,
  onExploreMap,
}: {
  entry: JournalPage;
  story?: StateStory;
  title: string;
  onOpen?: OpenMedia;
  onExploreMap?: () => void;
}) {
  if (entry.kind === "intro") {
    return <div className="state-journal__notes chasing50-intro-copy"><p>{CHASING50_INTRO}</p></div>;
  }
  if (entry.kind === "map") {
    return (
      <div className="chasing50-intro-map">
        <JournalMapPreview />
        <button type="button" className="chasing50-explore-map" onClick={onExploreMap}>Explore the map</button>
      </div>
    );
  }
  if (entry.kind === "details") return story ? <AscentDetails story={story} title={title} /> : null;
  if (entry.kind === "notes") {
    return (
      <div className="state-journal__notes-layout" data-with-clip={Boolean(entry.clip) || undefined}>
        <div className="state-journal__notes">
          <h3>Notes</h3>
          <p>{story?.notes}</p>
        </div>
        {entry.clip && <JournalMedia item={entry.clip} onOpen={onOpen} />}
      </div>
    );
  }

  return (
    <div className="state-journal__prints">
      <JournalMedia item={entry.item} onOpen={onOpen} mount={entry.lead ? "lead" : undefined} />
      {entry.supporting && <JournalMedia item={entry.supporting} onOpen={onOpen} mount="supporting" />}
    </div>
  );
}

function pauseOnDetach(video: HTMLVideoElement | null) {
  if (video) return () => video.pause();
}

function JournalMediaViewer({ item, captionId, onClose }: { item: StateMedia; captionId: string; onClose: () => void }) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const backdropPressed = useRef(false);
  const [failed, setFailed] = useState(false);
  const [intrinsicRatio, setIntrinsicRatio] = useState<number>();
  const video = isVideo(item);
  const width = item.width ?? 1200;
  const height = item.height ?? 800;
  const ratio = intrinsicRatio ?? (video && (!item.width || !item.height) ? 16 / 9 : width / height);
  const descriptionId = item.caption ? captionId : undefined;

  useLayoutEffect(() => {
    viewerRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className="note-detail state-journal-viewer"
      style={{ "--journal-viewer-ratio": ratio } as CSSProperties}
      ref={viewerRef}
      role="dialog"
      aria-modal="true"
      aria-label={item.alt}
      aria-describedby={descriptionId}
      tabIndex={-1}
      onPointerDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget;
      }}
      onPointerCancel={() => { backdropPressed.current = false; }}
      onClick={(event) => {
        const startedOnBackdrop = backdropPressed.current;
        backdropPressed.current = false;
        if (startedOnBackdrop && event.target === event.currentTarget) {
          onClose();
        } else if (document.activeElement === document.body) {
          event.currentTarget.focus({ preventScroll: true });
        }
      }}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) onClose();
        } else if (event.key === "Tab" && event.shiftKey && (event.target === event.currentTarget || event.target instanceof HTMLButtonElement)) {
          event.preventDefault();
          (event.currentTarget.querySelector("video") ?? event.currentTarget).focus({ preventScroll: true });
        }
      }}
    >
      <button className="state-journal__announcement" type="button" tabIndex={-1} onClick={onClose}>
        Close media viewer
      </button>
      {video ? (
        failed ? <p className="state-journal-viewer__error" role="status">This clip couldn’t be played.</p> : (
          <video
            className="state-journal-viewer__media"
            ref={pauseOnDetach}
            src={item.src}
            poster={item.posterSrc ?? item.thumbnailSrc}
            controls
            playsInline
            preload="metadata"
            aria-label={item.alt}
            aria-describedby={descriptionId}
            tabIndex={0}
            onLoadedMetadata={({ currentTarget }) => {
              if (currentTarget.videoWidth && currentTarget.videoHeight) {
                setIntrinsicRatio(currentTarget.videoWidth / currentTarget.videoHeight);
              }
            }}
            onError={() => {
              viewerRef.current?.focus({ preventScroll: true });
              setFailed(true);
            }}
          >
            Your browser does not support this video format.
          </video>
        )
      ) : (
        <Image
          className="state-journal-viewer__media"
          src={item.src}
          alt={item.alt}
          width={width}
          height={height}
          sizes="100vw"
          loading="eager"
          onLoad={({ currentTarget }) => {
            if (currentTarget.naturalWidth && currentTarget.naturalHeight) {
              setIntrinsicRatio(currentTarget.naturalWidth / currentTarget.naturalHeight);
            }
          }}
        />
      )}
      {descriptionId && <span className="state-journal__announcement" id={descriptionId}>{item.caption}</span>}
      <span className="state-journal__focus-end" tabIndex={0} onFocus={() => viewerRef.current?.focus({ preventScroll: true })} />
    </div>
  );
}

type JournalOverlayProps = {
  titleId: string;
  onClose: () => void;
  motionClass?: string;
};

type JournalIntro = {
  onExploreMap: () => void;
  onTurnBack: () => void;
  openingCover?: ReactNode;
};

export function StateDetailCard({ story, ...props }: JournalOverlayProps & { story: StateStory }) {
  return <JournalBook story={story} {...props} />;
}

export function Chasing50IntroBook({ intro, ...props }: JournalOverlayProps & { intro: JournalIntro }) {
  return <JournalBook intro={intro} {...props} />;
}

const introPages: JournalPage[] = [{ kind: "intro" }, { kind: "map" }];

function JournalBook({
  story,
  intro,
  titleId,
  onClose,
  motionClass = "anim-enter",
}: JournalOverlayProps & (
  { story: StateStory; intro?: never } | { story?: never; intro: JournalIntro }
)) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const returnToMedia = useRef<{ trigger: HTMLButtonElement; scrollTop: number } | null>(null);
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState<PageTurn | null>(null);
  const [viewingMedia, setViewingMedia] = useState<StateMedia | null>(null);
  const narrow = useSyncExternalStore(subscribeToJournalWidth, isNarrowJournal, () => false);
  const mountainName = story?.status === "complete" && story.mountainName;
  const title = mountainName || story?.name || "Introduction";
  const pages = intro ? introPages : mountainName && story ? composePages(story) : [];
  const start = narrow ? page : page - page % 2;
  const pageCount = narrow ? 1 : 2;
  const end = Math.min(start + pageCount, pages.length);

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const scroller = pagesRef.current;
    if (viewingMedia || !scroller || !returnToMedia.current) return;
    const { trigger, scrollTop } = returnToMedia.current;
    returnToMedia.current = null;
    scroller.scrollTop = scrollTop;
    (trigger.isConnected ? trigger : scroller).focus({ preventScroll: true });
  }, [viewingMedia]);

  useEffect(() => {
    if (!turn) return;
    // Clear the lifted sheet even if the browser cancels its animation.
    const timeout = window.setTimeout(() => setTurn(null), 350);
    return () => window.clearTimeout(timeout);
  }, [turn]);

  function openMedia(item: StateMedia, trigger: HTMLButtonElement, pageNumber: number) {
    returnToMedia.current = { trigger, scrollTop: pagesRef.current?.scrollTop ?? 0 };
    setPage(pageNumber);
    setTurn(null);
    setViewingMedia(item);
  }

  function turnPage(direction: PageDirection) {
    const next = start + (direction === "next" ? pageCount : -pageCount);
    if (!turn && next < 0 && intro) {
      intro.onTurnBack();
      return;
    }
    if (turn || next < 0 || next >= pages.length) return;

    const scroller = pagesRef.current;
    if (scroller) {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setTurn({
          direction,
          outgoing: pages[direction === "next" ? end - 1 : start],
          height: scroller.scrollHeight,
          scrollTop: scroller.scrollTop,
          scrollbar: scroller.offsetWidth - scroller.clientWidth,
        });
      }
      scroller.scrollTop = 0;
      scroller.focus({ preventScroll: true });
    }
    setPage(next);
  }

  const pageLabel = end - start === 1 ? `Page ${start + 1}` : `Pages ${start + 1}–${end}`;

  return (
    <div
      className={`note-detail state-journal-overlay ${motionClass}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="state-journal"
        data-intro={Boolean(intro) || undefined}
        data-incomplete={(!intro && !mountainName) || undefined}
        ref={dialogRef}
        role="dialog"
        aria-modal={viewingMedia ? undefined : true}
        aria-labelledby={titleId}
        inert={Boolean(viewingMedia)}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.defaultPrevented) return;
          if (event.key === "Escape") {
            event.preventDefault();
            if (!event.repeat) onClose();
            return;
          }

          if (event.key === "Tab" && event.shiftKey && (event.target === event.currentTarget || event.target === closeRef.current)) {
            event.preventDefault();
            const controls = event.currentTarget.querySelectorAll<HTMLElement>("button:not([tabindex='-1']), .state-journal__pages");
            controls[controls.length - 1]?.focus();
            return;
          }

          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          if (pages.length > 1) {
            event.preventDefault();
            turnPage(event.key === "ArrowRight" ? "next" : "previous");
          }
        }}
      >
        <button className="state-journal__close" ref={closeRef} type="button" onClick={onClose}>
          Close <span aria-hidden="true">×</span>
        </button>
        <div className="state-journal__paper">
          <header className="state-journal__identity">
            <span>{CHASING50_TITLE}</span>
            <h2 id={titleId}>{title}</h2>
          </header>
          <div className="state-journal__pages" ref={pagesRef} tabIndex={0} role="region" aria-label="Journal pages">
            {pages.length ? (
              <div className="state-journal__spread">
                {pages.slice(start, end).map((entry, index) => (
                  <div className="state-journal__page" key={start + index}>
                    <JournalPageContents
                      entry={entry}
                      story={story}
                      title={title}
                      onOpen={(item, trigger) => openMedia(item, trigger, start + index)}
                      onExploreMap={intro?.onExploreMap}
                    />
                  </div>
                ))}
              </div>
            ) : story && (
              <div className="state-journal__incomplete">
                <span className="state-journal__abbreviation" aria-hidden="true">{story.abbreviation}</span>
                <h3>{story.name}</h3>
                <p className="state-journal__status">Incomplete</p>
                <p>{story.content}</p>
              </div>
            )}
          </div>

          {(start > 0 || intro) && (
            <button className="state-journal__corner" data-direction="previous" type="button" aria-label={start === 0 ? "Return to journal cover" : "Turn back"} onClick={() => turnPage("previous")}>
              <span aria-hidden="true">←</span>
            </button>
          )}
          {end < pages.length && (
            <button className="state-journal__corner" data-direction="next" type="button" aria-label="Turn forward" onClick={() => turnPage("next")}>
              <span aria-hidden="true">→</span>
            </button>
          )}
          {pages.length > 1 && (
            <span className="state-journal__announcement" aria-live="polite">{pageLabel} of {pages.length}</span>
          )}

          {turn && (
            <div className="state-journal__turn-layer" data-direction={turn.direction} style={{ right: turn.scrollbar }} aria-hidden="true" inert>
              <div className="state-journal__turn-sheet" onAnimationEnd={() => setTurn(null)}>
                <div className="state-journal__turn-window">
                  <div className="state-journal__page state-journal__turn-print" style={{ minHeight: turn.height, top: -turn.scrollTop }}>
                    <JournalPageContents entry={turn.outgoing} story={story} title={title} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        <span className="state-journal__focus-end" tabIndex={0} onFocus={() => closeRef.current?.focus()} />
      </div>

      {intro?.openingCover}
      {viewingMedia && <JournalMediaViewer item={viewingMedia} captionId={`${titleId}-media-caption`} onClose={() => setViewingMedia(null)} />}
    </div>
  );
}
