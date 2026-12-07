import { BufferGeometry, Float32BufferAttribute } from "three";
import type { LandmarkPlaneAnchor } from "./landmarkProjection";

export const GALLERY_CRT_ID = "artwork-crt-video";
export const GALLERY_CRT_THUMBNAIL = "/gallery/thumbs/vidthumb.webp";
export const GALLERY_CRT_SCREEN: [number, number] = [1.62, 1.25];
export const GALLERY_PRINT_INSET = 0.009;
export const GALLERY_FRAME_SIZE = 0.302;
export const GALLERY_FRAME_INSERT = 0.272;
export const GALLERY_GRID_GAP = 0.026;
export const GALLERY_GRID_MAT = "#dfd1b7";

export type GalleryMediaOrigin = {
  initialAnchor: LandmarkPlaneAnchor | null;
  getAnchor: () => LandmarkPlaneAnchor | null;
  setLifted: (lifted: boolean) => void;
  insertTape?: (onInserted: () => void) => () => void;
};

export type GalleryControllerPickup = {
  move: (held: boolean, reducedMotion: boolean, onComplete: () => void) => () => void;
  resize: () => void;
  observeViewport: (onChange: () => void) => () => void;
  getButtonTarget: () => { x: number; y: number; width: number; height: number } | null;
  press: (onComplete: () => void) => () => void;
  restore: () => void;
};

export function galleryGridTiles(id: string) {
  const games = id === "artwork-mirror-cube-lower";
  const columns = games ? [[2, 198], [282, 478], [562, 754]] : [[0, 260], [260, 520], [520, 780]];
  const rows = games ? [[2, 262], [282, 542], [562, 820]] : columns;
  const imageWidth = games ? 754 : 780;
  const imageHeight = games ? 820 : 780;
  return rows.flatMap(([top, bottom], row) => columns.map(([left, right], column) => ({
    row, column,
    left: left / imageWidth,
    top: top / imageHeight,
    width: (right - left) / imageWidth,
    height: (bottom - top) / imageHeight,
    aspect: (right - left) / (bottom - top),
  })));
}

export function createGalleryGridGeometry(id: string) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const gap = GALLERY_FRAME_INSERT * GALLERY_GRID_GAP;
  const cell = (GALLERY_FRAME_INSERT - 2 * gap) / 3;
  const edge = (GALLERY_FRAME_INSERT - cell) / 2;

  for (const tile of galleryGridTiles(id)) {
    const x = -edge + tile.column * (cell + gap);
    const y = edge - tile.row * (cell + gap);
    const halfWidth = cell * Math.min(1, tile.aspect) / 2;
    const halfHeight = cell * Math.min(1, 1 / tile.aspect) / 2;
    const start = positions.length / 3;
    positions.push(x - halfWidth, y - halfHeight, 0, x + halfWidth, y - halfHeight, 0,
      x + halfWidth, y + halfHeight, 0, x - halfWidth, y + halfHeight, 0);
    const bottom = 1 - tile.top - tile.height;
    const top = 1 - tile.top;
    const right = tile.left + tile.width;
    uvs.push(tile.left, bottom, right, bottom, right, top, tile.left, top);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}
