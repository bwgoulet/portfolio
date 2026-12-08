import { CanvasTexture, SRGBColorSpace } from "three";
import type { LandmarkPlaneAnchor } from "./landmarkProjection";

export const PROJECT_PLAQUE_SIZE: [number, number] = [0.84, 0.315];

export type ProjectPlaqueOrigin = {
  artwork: HTMLCanvasElement;
  initialAnchor: LandmarkPlaneAnchor | null;
  getAnchor: () => LandmarkPlaneAnchor | null;
  setLifted: (lifted: boolean) => void;
};

export function createProjectPlaque(image: HTMLImageElement, title: string) {
  const artwork = document.createElement("canvas");
  artwork.width = 800;
  artwork.height = 300;
  const context = artwork.getContext("2d");

  if (context) {
    const { width, height } = artwork;
    const stain = context.createLinearGradient(0, 0, 0, height);
    stain.addColorStop(0, "#d9b68c");
    stain.addColorStop(1, "#bd946d");
    context.fillStyle = stain;
    context.fillRect(0, 0, width, height);

    for (let y = 15; y < height; y += 19) {
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(width * 0.27, y + 11, width * 0.72, y - 9, width, y + 3);
      context.strokeStyle = "#6842260d";
      context.lineWidth = 2;
      context.stroke();
    }

    context.strokeStyle = "#896343";
    context.lineWidth = 4;
    context.strokeRect(8, 8, width - 16, height - 16);

    const inset = { x: 36, y: 57, width: 244, height: 186, padding: 12 };
    const imageWidth = image.naturalWidth || image.width;
    const imageHeight = image.naturalHeight || image.height;
    if (imageWidth && imageHeight) {
      const { x, y, width: insetWidth, height: insetHeight, padding } = inset;
      const scale = Math.min((insetWidth - 2 * padding) / imageWidth, (insetHeight - 2 * padding) / imageHeight);
      const drawnWidth = imageWidth * scale;
      const drawnHeight = imageHeight * scale;
      context.beginPath();
      context.roundRect(x, y, insetWidth, insetHeight, 10);
      context.fillStyle = "#f1e5d5";
      context.fill();
      context.strokeStyle = "#896343";
      context.lineWidth = 3;
      context.stroke();
      context.drawImage(image, x + (insetWidth - drawnWidth) / 2, y + (insetHeight - drawnHeight) / 2, drawnWidth, drawnHeight);
    }

    context.font = "700 68px Georgia, 'Times New Roman', serif";
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    context.fillStyle = "#2d1e13";
    context.fillText(title, 308, 172, width - 344);
  }

  const texture = new CanvasTexture(artwork);
  texture.colorSpace = SRGBColorSpace;
  return { artwork, texture };
}
