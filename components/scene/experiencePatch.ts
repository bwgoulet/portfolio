import { CanvasTexture, SRGBColorSpace, type Camera, type Mesh } from "three";
import { projectLandmarkPlane, type LandmarkPlaneAnchor } from "./landmarkProjection";

const artworkWidth = 256;
const artworkHeight = 192;
export const EXPERIENCE_PATCH_WIDTH = 0.34;
export const EXPERIENCE_PATCH_HEIGHT = EXPERIENCE_PATCH_WIDTH * artworkHeight / artworkWidth;

export type PatchAnchor = LandmarkPlaneAnchor;

export type ExperiencePatchOrigin = {
  artwork: HTMLCanvasElement;
  initialAnchor: PatchAnchor | null;
  getAnchor: () => PatchAnchor | null;
  setLifted: (lifted: boolean) => void;
};

export type ExperiencePatchesHandle = {
  capture: (entryId: string) => ExperiencePatchOrigin | null;
};

export function createExperiencePatch(logo: HTMLImageElement, entryId: string) {
  const artwork = document.createElement("canvas");
  artwork.width = artworkWidth;
  artwork.height = artworkHeight;
  const context = artwork.getContext("2d");

  if (context) {
    const darkCloth = entryId === "the-nexus" || entryId === "unc-cs";
    const cloth = context.createLinearGradient(0, 0, artworkWidth, artworkHeight);
    cloth.addColorStop(0, darkCloth ? "#354b42" : "#e5d7bb");
    cloth.addColorStop(1, darkCloth ? "#233832" : "#cbbc9b");

    context.save();
    context.beginPath();
    context.roundRect(2, 2, artworkWidth - 4, artworkHeight - 4, 23);
    context.fillStyle = cloth;
    context.fill();
    context.clip();
    for (let x = 0; x < artworkWidth; x += 4) {
      context.fillStyle = "#352b2512";
      context.fillRect(x, 0, 1, artworkHeight);
    }
    for (let y = 0; y < artworkHeight; y += 4) {
      context.fillStyle = "#fff4df19";
      context.fillRect(0, y, artworkWidth, 1);
    }

    context.lineWidth = 5;
    context.strokeStyle = darkCloth ? "#1b2d28" : "#9c8663";
    context.stroke();
    context.beginPath();
    context.roundRect(12, 12, artworkWidth - 24, artworkHeight - 24, 15);
    context.lineWidth = 2.5;
    context.lineCap = "round";
    context.strokeStyle = darkCloth ? "#c0c2a1" : "#846c4f";
    context.setLineDash([5, 5]);
    context.stroke();
    context.restore();

    const logoWidth = logo.naturalWidth || logo.width;
    const logoHeight = logo.naturalHeight || logo.height;
    if (logoWidth && logoHeight) {
      const scale = Math.min(artworkWidth * 0.72 / logoWidth, artworkHeight * 0.73 / logoHeight);
      const width = logoWidth * scale;
      const height = logoHeight * scale;
      context.drawImage(logo, (artworkWidth - width) / 2, (artworkHeight - height) / 2, width, height);
    }
  }

  const texture = new CanvasTexture(artwork);
  texture.colorSpace = SRGBColorSpace;
  return { artwork, texture };
}

export function projectExperiencePatch(mesh: Mesh, camera: Camera, canvas: HTMLCanvasElement): PatchAnchor | null {
  return projectLandmarkPlane(mesh, camera, canvas, EXPERIENCE_PATCH_WIDTH, EXPERIENCE_PATCH_HEIGHT);
}
