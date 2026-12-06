import { CanvasTexture, SRGBColorSpace, Vector3, type Camera, type Mesh } from "three";

const artworkWidth = 256;
const artworkHeight = 192;
export const EXPERIENCE_PATCH_WIDTH = 0.34;
export const EXPERIENCE_PATCH_HEIGHT = EXPERIENCE_PATCH_WIDTH * artworkHeight / artworkWidth;

type ScreenPoint = { x: number; y: number };
export type PatchAnchor = {
  center: ScreenPoint;
  horizontal: ScreenPoint;
  vertical: ScreenPoint;
};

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
  if (!mesh.parent || !canvas.isConnected || document.visibilityState === "hidden") return null;
  const viewport = canvas.getBoundingClientRect();
  if (!viewport.width || !viewport.height) return null;

  mesh.updateWorldMatrix(true, false);
  camera.updateWorldMatrix(true, false);
  const project = (x: number, y: number) => new Vector3(x, y, 0).applyMatrix4(mesh.matrixWorld).project(camera);
  const halfWidth = EXPERIENCE_PATCH_WIDTH / 2;
  const halfHeight = EXPERIENCE_PATCH_HEIGHT / 2;
  const corners = [
    project(-halfWidth, halfHeight), project(halfWidth, halfHeight),
    project(-halfWidth, -halfHeight), project(halfWidth, -halfHeight),
  ];
  if (corners.some(({ x, y, z }) => !Number.isFinite(x) || !Number.isFinite(y) || z < -1 || z > 1)) return null;

  const points = corners.map(({ x, y }) => ({
    x: viewport.left + (x + 1) * viewport.width / 2,
    y: viewport.top + (1 - y) * viewport.height / 2,
  }));
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const visibleWidth = Math.min(window.innerWidth, viewport.right, Math.max(...xs)) - Math.max(0, viewport.left, Math.min(...xs));
  const visibleHeight = Math.min(window.innerHeight, viewport.bottom, Math.max(...ys)) - Math.max(0, viewport.top, Math.min(...ys));
  if (visibleWidth < 8 || visibleHeight < 8) return null;

  const [topLeft, topRight, bottomLeft, bottomRight] = points;
  // Average opposite edges so the travelling canvas starts at the projected patch.
  return {
    center: { x: (topLeft.x + topRight.x + bottomLeft.x + bottomRight.x) / 4, y: (topLeft.y + topRight.y + bottomLeft.y + bottomRight.y) / 4 },
    horizontal: { x: (topRight.x - topLeft.x + bottomRight.x - bottomLeft.x) / 2, y: (topRight.y - topLeft.y + bottomRight.y - bottomLeft.y) / 2 },
    vertical: { x: (bottomLeft.x - topLeft.x + bottomRight.x - topRight.x) / 2, y: (bottomLeft.y - topLeft.y + bottomRight.y - topRight.y) / 2 },
  };
}
