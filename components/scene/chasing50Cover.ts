import { getImageProps } from "next/image";
import type { LandmarkPlaneAnchor } from "./landmarkProjection";

export const CHASING50_TITLE = "Chasing 50";
export const CHASING50_COVER_COLOR = "#324a3a";
export const CHASING50_COVER_INK = "#f4e6c9";
export const CHASING50_COVER_WIDTH = 0.48;
export const CHASING50_COVER_HEIGHT = 0.60;
export const CHASING50_COVER_RATIO = CHASING50_COVER_WIDTH / CHASING50_COVER_HEIGHT;
export const CHASING50_PHOTO = { left: 0.16, top: 0.25, width: 0.68, height: 0.66 };
export const CHASING50_TITLE_SIZE = 0.12;
export const CHASING50_TITLE_CENTER = 0.135;

// Both covers use the same optimized derivative of the existing climbing photo.
export const { props: CHASING50_PHOTO_IMAGE } = getImageProps({
  src: "/elcap.jpg",
  alt: "Chasing 50 thumbnail",
  width: 384,
  height: 512,
});

export const CHASING50_INTRO = "I love travelling and climbing, and have wanted to travel across the country for years now. This summer I got into peakbagging, and shortly after I learned about highpointing. It's a fascinating and diverse journey; your next state might be a short walk to Jerimoth Hill, a drive 4 hours to the 'remote' Mt. Sunflower, or a multi-week expedition to Denali's chilling peak. So, I've taken up the personal project of reaching the highest point in all 50 states! I'll be tackling the northeast this fall, enjoying the foliage, and updating the map for the first time - you can track my chase for 50 here!";

export type Chasing50BookOrigin = {
  anchor: LandmarkPlaneAnchor;
  setLifted: (lifted: boolean) => void;
};

export type Chasing50BookHandle = {
  capture: () => Chasing50BookOrigin | null;
};
