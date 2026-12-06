import type { LandmarkPlaneAnchor } from "./landmarkProjection";

export const INTRO_PORTRAIT_WIDTH = 0.4;
export const INTRO_PORTRAIT_HEIGHT = INTRO_PORTRAIT_WIDTH * 1356 / 858;
export const INTRO_PRINT_SIZE: [number, number] = [INTRO_PORTRAIT_WIDTH + 0.06, INTRO_PORTRAIT_HEIGHT + 0.06];
export const INTRO_NOTE_SIZE: [number, number] = [0.17, 0.21];

export type IntroductionOrigin = {
  portrait: LandmarkPlaneAnchor | null;
  note: LandmarkPlaneAnchor | null;
  noteArtwork: HTMLCanvasElement;
  setLifted: (lifted: boolean) => void;
};

export type IntroductionHandle = {
  capture: () => IntroductionOrigin | null;
};

export function createIntroductionLabel() {
  const artwork = document.createElement("canvas");
  artwork.width = 448;
  artwork.height = 104;
  const context = artwork.getContext("2d");
  if (!context) return artwork;

  context.beginPath();
  context.roundRect(2, 2, 444, 100, 12);
  context.fillStyle = "#e0c99d";
  context.fill();
  context.save();
  context.clip();
  context.fillStyle = "#78634219";
  for (let y = 4; y < artwork.height; y += 4) context.fillRect(0, y, artwork.width, 1);
  context.fillStyle = "#fff1cd30";
  for (let x = 3; x < artwork.width; x += 4) context.fillRect(x, 0, 1, artwork.height);
  context.restore();

  context.beginPath();
  context.roundRect(10, 10, 428, 84, 8);
  context.strokeStyle = "#7b6243";
  context.lineWidth = 2.5;
  context.lineCap = "round";
  context.setLineDash([6, 5]);
  context.stroke();
  context.fillStyle = "#332f25";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "700 62px Georgia, serif";
  context.fillText("Introduction", artwork.width / 2, artwork.height / 2 + 1, 402);
  return artwork;
}

export function createIntroductionNote() {
  const artwork = document.createElement("canvas");
  artwork.width = 170;
  artwork.height = 210;
  const context = artwork.getContext("2d");
  if (!context) return artwork;

  const paper = context.createLinearGradient(0, 0, 120, 210);
  paper.addColorStop(0, "#fff0d3");
  paper.addColorStop(1, "#e5cba0");
  context.beginPath();
  context.moveTo(2, 2);
  context.lineTo(124, 2);
  context.lineTo(168, 46);
  context.lineTo(168, 208);
  context.lineTo(2, 208);
  context.closePath();
  context.fillStyle = paper;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = "#aa8c60";
  context.stroke();

  context.beginPath();
  context.moveTo(124, 2);
  context.lineTo(124, 46);
  context.lineTo(168, 46);
  context.closePath();
  context.fillStyle = "#cbb184";
  context.fill();

  context.strokeStyle = "#9b7c4e66";
  context.lineWidth = 1.5;
  for (let y = 74; y <= 170; y += 24) {
    context.beginPath();
    context.moveTo(23, y);
    context.lineTo(y === 170 ? 107 : 145, y);
    context.stroke();
  }
  return artwork;
}
