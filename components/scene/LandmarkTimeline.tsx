"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { EXPERIENCE_ENTRIES } from "./experienceData";
import { PROJECT_NOTES } from "./projectNotes";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type Entry = { id: string; name: string; date: string };

function positionEntries(entries: Entry[]) {
  const dated = entries.flatMap((entry) => {
    const [, monthName, startYear] = /^([A-Za-z]+)(?:\s+(\d{4}))?/.exec(entry.date) ?? [];
    const month = MONTHS.indexOf(monthName);
    // A range like "January - March 2022" gives the year at the end.
    const year = startYear ?? /\b\d{4}\b/.exec(entry.date)?.[0];
    return month >= 0 && year ? [{ ...entry, start: Date.UTC(Number(year), month, 1) }] : [];
  }).sort((left, right) => left.start - right.start);

  const earliest = dated[0]?.start ?? 0;
  const span = (dated[dated.length - 1]?.start ?? earliest) - earliest;
  return dated.map((entry) => ({ ...entry, position: span ? (entry.start - earliest) / span : 0.5 }));
}

const TIMELINES = {
  Experience: positionEntries(EXPERIENCE_ENTRIES.map(({ id, company, date }) => ({ id, name: company, date }))),
  Projects: positionEntries(PROJECT_NOTES.map(({ id, title, resumeDate }) => ({ id, name: title, date: resumeDate ?? "" }))),
};

const KNOB_Y = [22, 68];
const YARN_Y = 45;
const TAP_GAP = 48;

export type BoardTimelineAnchor = {
  left: number;
  y: number;
  width: number;
  angle: number;
  hitOffset: number;
  reserve: number;
};

function positionButtons(positions: number[], width: number, lanes: number) {
  const centers = positions.map((position) => position * width);
  for (let lane = 0; lane < lanes; lane += 1) {
    const indexes = centers.map((_, index) => index).filter((index) => index % lanes === lane);
    const gap = Math.min(TAP_GAP, width / Math.max(1, indexes.length - 1));
    let left = -gap;
    for (const index of indexes) {
      centers[index] = Math.max(centers[index], left + gap);
      left = centers[index];
    }
    let right = width + gap;
    // Pack back from the right edge if overlapping dates pushed a target past it.
    for (const index of indexes.reverse()) {
      centers[index] = Math.min(centers[index], right - gap);
      right = centers[index];
    }
  }
  return centers;
}

export function LandmarkTimeline({
  landmark,
  boardAnchor,
  activeId,
  onSelect,
}: {
  landmark: keyof typeof TIMELINES;
  boardAnchor?: BoardTimelineAnchor | null;
  activeId?: string;
  onSelect: (id: string, control: HTMLButtonElement) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => setTrackWidth(track.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  const entries = TIMELINES[landmark];
  const isOnBoard = landmark === "Experience";
  const singleRow = isOnBoard && trackWidth >= (entries.length - 1) * 44;
  const centers = positionButtons(entries.map(({ position }) => position), trackWidth, singleRow ? 1 : 2);
  const rows = centers.map((center, index) => {
    if (singleRow) {
      // A short angled tie keeps the real date visible when targets need extra room.
      return Math.abs(center - entries[index].position * trackWidth) > 1 ? YARN_Y + 5 : YARN_Y;
    }
    const isIsolated = centers.every((other, otherIndex) => (
      otherIndex === index || Math.abs(center - other) >= TAP_GAP
    ));
    return isIsolated ? YARN_Y : KNOB_Y[index % 2];
  });
  const hitOffset = boardAnchor?.hitOffset ?? 0;
  const boardStyle = isOnBoard
    ? boardAnchor
      ? {
          left: boardAnchor.left,
          top: boardAnchor.y - YARN_Y,
          width: boardAnchor.width,
          transform: `rotate(${boardAnchor.angle}rad)`,
          "--timeline-hit-offset": `${hitOffset}px`,
        } as CSSProperties
      : { visibility: "hidden" } as const
    : undefined;

  return (
    <nav
      className={`landmark-timeline landmark-timeline--${isOnBoard ? "board" : "projects"}`}
      aria-label={`${landmark} timeline`}
      style={boardStyle}
    >
      <div className="landmark-timeline__track" ref={trackRef}>
        <div className="landmark-timeline__yarn" aria-hidden="true" />
        <svg className="landmark-timeline__ties" width="100%" height="100%" aria-hidden="true">
          {entries.map(({ id, position }, index) => (
            <line
              key={id}
              x1={`${position * 100}%`}
              y1={YARN_Y}
              x2={trackWidth ? centers[index] : `${position * 100}%`}
              y2={rows[index]}
              className={id === activeId ? "is-current" : undefined}
            />
          ))}
        </svg>
        {entries.map(({ id, name, date, position }, index) => {
          const center = trackWidth ? centers[index] : position * 100 + "%";
          const alignment = trackWidth ? centers[index] / trackWidth : position;
          const y = rows[index];
          return (
            <button
              key={id}
              type="button"
              className="landmark-timeline__entry"
              aria-label={`${name}, ${date}`}
              aria-current={id === activeId ? "true" : undefined}
              aria-haspopup="dialog"
              style={{
                left: center,
                top: y + hitOffset,
                "--label-align": `${-alignment * 100}%`,
                "--label-rise": `${y + hitOffset - KNOB_Y[0]}px`,
              } as CSSProperties}
              onClick={(event) => onSelect(id, event.currentTarget)}
            >
              <span className="landmark-timeline__knot" aria-hidden="true" />
              <span className="landmark-timeline__label" aria-hidden="true">
                <strong>{name}</strong>
                <span>{date}</span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
