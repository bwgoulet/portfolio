"use client";

import { useLayoutEffect, useRef } from "react";
import { DetailLinkRow, type DetailLink } from "./DetailLinkRow";

export function DetailMetadata({
  date,
  location,
  links,
  inProjectMarker = false,
}: {
  date?: string;
  location?: string;
  links?: readonly DetailLink[];
  inProjectMarker?: boolean;
}) {
  const metadataRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const metadata = metadataRef.current;
    if (!inProjectMarker || !metadata) return;
    const text = metadata.querySelector<HTMLElement>(".detail-metadata__text");
    const fields = metadata.querySelector<HTMLElement>(".project-marker__metadata-fields");
    const dateField = metadata.querySelector<HTMLElement>(".project-marker__date");
    const locationField = metadata.querySelector<HTMLElement>(".project-marker__location");
    const linkRow = metadata.querySelector<HTMLElement>(".detail-link-row");
    const update = () => {
      const linksWrapped = Boolean(text && linkRow && linkRow.offsetTop >= text.offsetTop + text.offsetHeight);
      metadata.toggleAttribute("data-links-wrapped", linksWrapped);
      metadata.toggleAttribute("data-fields-inline", Boolean(dateField && locationField && dateField.offsetTop === locationField.offsetTop));
      // Keep the thumbnail's grid track stable when a field takes an extra line.
      if (text && fields) {
        const extraLineSpace = Math.max(0, fields.offsetHeight - text.offsetHeight);
        metadata.style.setProperty("--marker-link-shift", `${extraLineSpace / 2}px`);
      }
    };
    update();
    const observer = new ResizeObserver(update);
    if (text) observer.observe(text);
    if (fields) observer.observe(fields);
    if (linkRow) observer.observe(linkRow);
    return () => observer.disconnect();
  }, [date, inProjectMarker, links, location]);

  const hasText = Boolean(date || location);
  if (!hasText && !links?.length) return null;

  const locality = location?.match(/(?:^|, )([^,]+, [A-Z]{2})$/)?.[1];
  const metadataText = (
    <>
      {date}
      {date && location && (
        <>{" "}<span className="detail-metadata__dot" aria-hidden="true">·</span>{"\u00a0"}</>
      )}
      {location}
    </>
  );

  return (
    <div className={inProjectMarker ? "detail-metadata detail-metadata--marker" : "detail-metadata"} ref={metadataRef}>
      {hasText && (
        <span className="detail-metadata__text">
          {inProjectMarker ? (
            <>
              <span className="project-marker__metadata-measure" aria-hidden="true">{metadataText}</span>
              <span className="project-marker__metadata-fields">
                {date && <span className="project-marker__date">{date}</span>}
                {location && (
                  <span className="project-marker__location">
                    {locality ? <>{location.slice(0, -locality.length)}<span className="project-marker__locality">{locality}</span></> : location}
                  </span>
                )}
              </span>
            </>
          ) : metadataText}
        </span>
      )}
      <DetailLinkRow links={links} />
    </div>
  );
}
