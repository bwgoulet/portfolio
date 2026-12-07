import { GALLERY_PRINT_INSET } from "./galleryPresentation";

export type GalleryPhoto = {
  id: string;
  position: [number, number, number];
  size: [number, number];
  rotation: number;
  pinOffsetX: number;
  imageSrc: string;
  textureSrc: string;
  title: string;
  description: string;
  descriptionList?: string[];
};

export type GalleryFramedPrint = {
  imageSize: [number, number];
  frameSize: [number, number];
  border: number;
  backNote: string[];
};

export type GalleryDetail = Pick<
  GalleryPhoto,
  "id" | "imageSrc" | "textureSrc" | "title" | "description"
> & {
  descriptionList?: string[];
  framedPrint?: GalleryFramedPrint;
  videoEmbedUrl?: string;
  galleryVideoEmbedUrl?: string;
  videoPoster?: string;
  videoAspect?: number;
};

function wallPrintSize(width: number, height: number): GalleryPhoto["size"] {
  const aspect = width / height;
  const printHeight = Math.sqrt(0.02 / aspect);
  const mat = 2 * GALLERY_PRINT_INSET;
  return [printHeight * aspect + mat, printHeight + mat];
}

export const GALLERY_PHOTOS: GalleryPhoto[] = [
  {
    id: "photo-01",
    position: [-0.465, 1.515, -0.759],
    size: wallPrintSize(256, 170),
    rotation: -0.08,
    pinOffsetX: -0.02,
    imageSrc: "/gallery/hacknc_jump.jpeg",
    textureSrc: "/gallery/thumbs/hacknc_jump.webp",
    title: "HackNC 2023",
    description: "A picture of the team and I from HackNC 2023!",
  },
  {
    id: "photo-02",
    position: [0.343, 1.529, -0.759],
    size: wallPrintSize(192, 256),
    rotation: -0.035,
    pinOffsetX: 0.018,
    imageSrc: "/gallery/beatduke.jpg",
    textureSrc: "/gallery/thumbs/beatduke.webp",
    title: "UNC > Duke",
    description: "We beat Duke! Celebrating at Franklin St with friends, after a historic final four win at Coach K's final game.",
  },
  {
    id: "photo-03",
    position: [0.075, 1.505, -0.759],
    size: wallPrintSize(256, 144),
    rotation: 0.035,
    pinOffsetX: -0.015,
    imageSrc: "/gallery/pywteam.jpg",
    textureSrc: "/gallery/thumbs/pywteam.webp",
    title: "Podcast YourWay",
    description: "A picture of the team and I working on PYW.",
  },
  {
    id: "photo-04",
    position: [-0.371, 1.037, -0.759],
    size: wallPrintSize(192, 256),
    rotation: 0.055,
    pinOffsetX: 0.016,
    imageSrc: "/gallery/fanclub.jpg",
    textureSrc: "/gallery/thumbs/fanclub.webp",
    title: "Moondog",
    description: "A picture of me with my friends Mason and Calen at our weekly melee tournament!",
  },
  {
    id: "photo-05",
    position: [0.21, 1.256, -0.759],
    size: wallPrintSize(256, 144),
    rotation: -0.045,
    pinOffsetX: -0.018,
    imageSrc: "/gallery/hgod.jpg",
    textureSrc: "/gallery/thumbs/hgod.webp",
    title: "Playing Hungrybox",
    description: "Had an opportunity to play Hungrybox during a trip to NYC - I beat him in Times Square!",
  },
  {
    id: "photo-06",
    position: [-0.2, 1.536, -0.759],
    size: wallPrintSize(192, 256),
    rotation: 0.05,
    pinOffsetX: 0.02,
    imageSrc: "/gallery/crater lake.jpg",
    textureSrc: "/gallery/thumbs/crater-lake.webp",
    title: "Crater Lake",
    description: "A picture of me on my travels!",
  },
  {
    id: "photo-07",
    position: [-0.255, 1.278, -0.759],
    size: wallPrintSize(256, 170),
    rotation: -0.045,
    pinOffsetX: 0.014,
    imageSrc: "/gallery/hellopio.jpg",
    textureSrc: "/gallery/thumbs/hellopio.webp",
    title: "UNC Smash",
    description: "A picture of me playing in tournament at one of our UNC fests.",
  },
  {
    id: "photo-08",
    position: [-0.027, 1.293, -0.759],
    size: wallPrintSize(192, 256),
    rotation: 0.025,
    pinOffsetX: -0.016,
    imageSrc: "/gallery/lily.jpg",
    textureSrc: "/gallery/thumbs/lily.webp",
    title: "Santa Cruz",
    description: "A picture of my sister and I after traveling coast to coast.",
  },
  {
    id: "photo-09",
    position: [0.151, 1.026, -0.759],
    size: wallPrintSize(192, 256),
    rotation: -0.065,
    pinOffsetX: 0.016,
    imageSrc: "/gallery/tarheel10.jpg",
    textureSrc: "/gallery/thumbs/tarheel10.webp",
    title: "Tarheel 10",
    description: "A picture of me after running the Tarheel 10-miler. I run it every year!",
  },
  {
    id: "photo-10",
    position: [-0.111, 1.057, -0.759],
    size: wallPrintSize(256, 192),
    rotation: -0.01,
    pinOffsetX: -0.014,
    imageSrc: "/gallery/grad.jpg",
    textureSrc: "/gallery/thumbs/grad.webp",
    title: "Graduation",
    description: "A picture of my friend Noah and I at graduation!",
  },
  {
    id: "photo-11",
    position: [0.423, 1.052, -0.759],
    size: wallPrintSize(256, 179),
    rotation: 0.055,
    pinOffsetX: 0.015,
    imageSrc: "/gallery/acting.jpg",
    textureSrc: "/gallery/thumbs/acting.webp",
    title: "Performance",
    description: "A picture of me performing at a comedy show. I got to work alongside SNL writers, it was super cool!",
  },
];

export const CABIN_INTERIOR_ARTWORKS: GalleryDetail[] = [
  {
    id: "artwork-framed-painting",
    imageSrc: "/gallery/prs25.jpg",
    textureSrc: "/gallery/thumbs/prs25.webp",
    title: "UNCCH Ultimate Pr (Spring '25)",
    description:
      "Commisioned art piece from our Spring '25 Ult season.",
  },
  {
    id: "artwork-wall-mounted-painting",
    imageSrc: "/gallery/prf25.png",
    textureSrc: "/gallery/thumbs/prf25.webp",
    title: "UNCCH Ultimate Pr (Fall '25)",
    description:
      "Commisioned art piece from our Fall '25 Ult season.",
  },
  {
    id: "artwork-mirror-cube-upper",
    imageSrc: "/gallery/album9.png",
    textureSrc: "/gallery/thumbs/album9.webp",
    title: "Album 3x3",
    description:
      "A collection of some of my favorite albums! From top-left to bottom-right:",
    descriptionList: [
      "Ryo Fukui - Scenery",
      "Kendrick Lamar - To Pimp A Butterfly",
      "Clairo - Charm",
      "Men I Trust - Oncle Jazz",
      "Magdalena Bay - Imaginal Disk",
      "Khruangbin - Con Todo El Mundo",
      "Steely Dan - Can't Buy A Thrill",
      "Gorillaz - Demon Days",
      "Beach Fossils - Somersault",
    ],
  },
  {
    id: "artwork-mirror-cube-lower",
    imageSrc: "/gallery/game9.png",
    textureSrc: "/gallery/thumbs/game9.webp",
    title: "Game 3x3",
    description:
      "A collection of some of my favorite games! From top-left to bottom-right:",
    descriptionList: [
      "Celeste",
      "Cairn",
      "Super Metroid",
      "Final Fantasy VII",
      "Super Smash Bros. Melee",
      "Super Monkey Ball 2",
      "The Legend of Zelda: Ocarina of Time",
      "Omori",
      "Sid Meier's Civilization V",
    ],
  },
  {
    id: "artwork-crt-video",
    imageSrc: "/gallery/grad.jpg",
    textureSrc: "/gallery/thumbs/grad.webp",
    title: "carolina in my mind",
    description:
      "A short film I made around the time I graduated from UNC.",
    galleryVideoEmbedUrl: "https://player.mediadelivery.net/embed/834683/b877842d-fc20-4e18-93c0-fc92aaa9d8f0",
    videoPoster: "/gallery/thumbs/vidthumb.webp",
    videoEmbedUrl: "https://www.youtube.com/embed/LED7Pzxuee8",
  },
];

export const CONTROLLER_VIDEO: GalleryDetail = {
  id: "gamecube-watchtower",
  title: "Along the Watchtower",
  description: "",
  imageSrc: "",
  textureSrc: "",
  galleryVideoEmbedUrl: "https://player.mediadelivery.net/embed/834683/1b25ed43-52ff-4b53-8965-0e006a959e1e",
  videoAspect: 2628 / 2160,
};

export const CABIN_DISPLAY_GRIDS = CABIN_INTERIOR_ARTWORKS.filter(({ id }) =>
  id === "artwork-mirror-cube-upper" || id === "artwork-mirror-cube-lower",
);

const DRAGON_GATE_IMAGE_SIZE: [number, number] = [1024, 1536];
const DRAGON_GATE_PRINT_HEIGHT = 0.59;
const DRAGON_GATE_FRAME_BORDER = 0.0225;

export const DRAGON_GATE_ARTWORK = {
  id: "artwork-dragon-gate",
  title: "Dragon Gate",
  description: "",
  imageSrc: "/gallery/dragon.png",
  textureSrc: "/gallery/thumbs/dragon.webp",
  framedPrint: {
    imageSize: DRAGON_GATE_IMAGE_SIZE,
    frameSize: [
      DRAGON_GATE_PRINT_HEIGHT * DRAGON_GATE_IMAGE_SIZE[0] / DRAGON_GATE_IMAGE_SIZE[1] + 2 * DRAGON_GATE_FRAME_BORDER,
      DRAGON_GATE_PRINT_HEIGHT + 2 * DRAGON_GATE_FRAME_BORDER,
    ],
    border: DRAGON_GATE_FRAME_BORDER,
    backNote: [
      "There’s an old Chinese legend about a carp that swims upstream in the Yellow River. If it makes it through the perilous journey upstream to the Dragon Gate, it becomes a magnificent dragon.", 
      "Among friends and competitors across my life, I've earned the nickname of 'The Dragon' for my love of the legend, fierce playstyle, and persistent way of life. These days, I'm trying to find what lies beyond the gate... dragon's were meant to fly."
    ],
  },
} satisfies GalleryDetail;

export const CABIN_INTERIOR_MODEL_ASSETS = [
  "/models/Chair.glb",
  "/models/Table.glb",
  "/models/CRT.glb",
  "/models/Game Cube Controller.glb",
] as const;

export const CABIN_INTERIOR_TEXTURE_ASSETS = [
  "/gallery/thumbs/vidthumb.webp",
  DRAGON_GATE_ARTWORK.textureSrc,
  "/textures-optimized/wood_floor_worn_diff_4k.jpg",
  "/textures-optimized/stained_pine_diff_4k.jpg",
  "/textures-optimized/oak_veneer_01_diff_4k.jpg",
  ...Array.from(
    new Set([
      ...GALLERY_PHOTOS.map((photo) => photo.textureSrc),
      ...CABIN_DISPLAY_GRIDS.map((artwork) => artwork.textureSrc),
    ]),
  ),
] as const;
