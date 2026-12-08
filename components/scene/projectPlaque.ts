import { CanvasTexture, SRGBColorSpace } from "three";
import type { LandmarkPlaneAnchor } from "./landmarkProjection";

export const PROJECT_PLAQUE_SIZE: [number, number] = [0.72, 0.27];

export type ProjectPlaqueOrigin = {
  artwork: HTMLCanvasElement;
  initialAnchor: LandmarkPlaneAnchor | null;
  getAnchor: () => LandmarkPlaneAnchor | null;
  setLifted: (lifted: boolean) => void;
};

export function createProjectPlaque(image: HTMLImageElement, title: string) {
  const artwork = document.createElement("canvas");
  artwork.width = 640;
  artwork.height = 240;
  const context = artwork.getContext("2d");

  if (context) {
    const { width, height } = artwork;
    const stain = context.createLinearGradient(0, 0, 0, height);
    stain.addColorStop(0, "#e3bb86");
    stain.addColorStop(1, "#b48051");
    context.fillStyle = stain;
    context.fillRect(0, 0, width, height);

    for (let y = 15; y < height; y += 19) {
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(width * 0.27, y + 11, width * 0.72, y - 9, width, y + 3);
      context.strokeStyle = y % 2 ? "#6a3c2115" : "#ffebbc30";
      context.lineWidth = 3;
      context.stroke();
    }

    context.strokeStyle = "#805232";
    context.lineWidth = 12;
    context.strokeRect(5, 5, width - 10, height - 10);
    context.strokeStyle = "#f4d39b";
    context.lineWidth = 2;
    context.strokeRect(15, 15, width - 30, height - 30);

    const thumbnail = { x: 34, y: 60, size: 120 };
    const imageWidth = image.naturalWidth || image.width;
    const imageHeight = image.naturalHeight || image.height;
    if (imageWidth && imageHeight) {
      const cropSize = Math.min(imageWidth, imageHeight);
      const { x, y, size } = thumbnail;
      context.beginPath();
      context.roundRect(x, y, size, size, 13);
      context.save();
      context.clip();
      context.drawImage(image, (imageWidth - cropSize) / 2, (imageHeight - cropSize) / 2, cropSize, cropSize, x, y, size, size);
      context.restore();
      context.strokeStyle = "#684229";
      context.lineWidth = 5;
      context.stroke();
    }

    context.font = "700 62px Georgia, 'Times New Roman', serif";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = "#322014";
    context.fillText(title, 182, height / 2, width - 208);
  }

  const texture = new CanvasTexture(artwork);
  texture.colorSpace = SRGBColorSpace;
  return { artwork, texture };
}
