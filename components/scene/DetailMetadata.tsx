import { DetailLinkRow, type DetailLink } from "./DetailLinkRow";

export function DetailMetadata({
  date,
  location,
  links,
}: {
  date?: string;
  location?: string;
  links?: readonly DetailLink[];
}) {
  const hasText = Boolean(date || location);
  if (!hasText && !links?.length) return null;

  return (
    <div className="detail-metadata">
      {hasText && (
        <span className="detail-metadata__text">
          {date}
          {date && location && (
            <>{" "}<span className="detail-metadata__dot" aria-hidden="true">·</span>{"\u00a0"}</>
          )}
          {location}
        </span>
      )}
      <DetailLinkRow links={links} />
    </div>
  );
}
