"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh } from "three";
import { ISLAND_GROUND_INTERACTION_MIN_Y } from "@/config/sceneConfig";
import {
  CHASING50_COVER_CLOTH,
  CHASING50_COVER_COLOR,
  CHASING50_COVER_HEIGHT,
  CHASING50_COVER_RATIO,
  CHASING50_COVER_SPINE,
  CHASING50_COVER_WIDTH,
  CHASING50_PAGE_COLOR,
  CHASING50_PAGE_EDGE_COLOR,
  CHASING50_PHOTO,
  CHASING50_PHOTO_IMAGE,
  CHASING50_TITLE,
  type Chasing50BookHandle,
} from "./chasing50Cover";
import { LandmarkTitle } from "./LandmarkTitle";
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from "./landmarkPointer";
import { projectLandmarkPlane } from "./landmarkProjection";
import { SceneObjectButton } from "./SceneObjectButton";
import { createTrailSignGeometry, TRAIL_SIGN_FACE_Z, TRAIL_SIGN_HEIGHT } from "./trailGeometry";

const SPINE_WIDTH = CHASING50_COVER_WIDTH * CHASING50_COVER_SPINE.width;

function useCoverTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    const width = canvas.width = 384;
    const height = canvas.height = width / CHASING50_COVER_RATIO;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = CHASING50_COVER_COLOR;
      context.fillRect(0, 0, width, height);
      const spine = width * CHASING50_COVER_SPINE.width;
      context.fillStyle = CHASING50_COVER_SPINE.color;
      context.fillRect(0, 0, spine, height);
      context.fillStyle = CHASING50_COVER_SPINE.seamColor;
      context.fillRect(spine, 0, width * CHASING50_COVER_SPINE.seamWidth, height);

      const spacing = width * CHASING50_COVER_CLOTH.spacing;
      const threadWidth = width * CHASING50_COVER_CLOTH.threadWidth;
      context.fillStyle = CHASING50_COVER_CLOTH.shadow;
      for (let x = 0; x < width; x += spacing) context.fillRect(x, 0, threadWidth, height);
      context.fillStyle = CHASING50_COVER_CLOTH.highlight;
      for (let y = 0; y < height; y += spacing) context.fillRect(0, y, width, threadWidth);
    }
    const cover = new CanvasTexture(canvas);
    cover.colorSpace = SRGBColorSpace;
    return cover;
  }, []);

  useEffect(() => {
    const image = new window.Image();
    image.onload = () => {
      const canvas = texture.image as HTMLCanvasElement;
      const context = canvas.getContext("2d");
      if (!context || !image.naturalWidth || !image.naturalHeight) return;
      const left = canvas.width * CHASING50_PHOTO.left;
      const top = canvas.height * CHASING50_PHOTO.top;
      const width = canvas.width * CHASING50_PHOTO.width;
      const height = canvas.height * CHASING50_PHOTO.height;
      const border = canvas.width * CHASING50_PHOTO.borderWidth;
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const sourceWidth = width / scale;
      const sourceHeight = height / scale;
      context.fillStyle = CHASING50_PHOTO.borderColor;
      context.fillRect(left - border, top - border, width + 2 * border, height + 2 * border);
      context.drawImage(
        image,
        (image.naturalWidth - sourceWidth) / 2,
        (image.naturalHeight - sourceHeight) / 2,
        sourceWidth,
        sourceHeight,
        left,
        top,
        width,
        height,
      );

      const corner = width * CHASING50_PHOTO.cornerSize;
      const right = left + width;
      const bottom = top + height;
      context.fillStyle = CHASING50_PHOTO.cornerColor;
      context.beginPath();
      context.moveTo(left, top);
      context.lineTo(left + corner, top);
      context.lineTo(left, top + corner);
      context.closePath();
      context.moveTo(right, bottom);
      context.lineTo(right - corner, bottom);
      context.lineTo(right, bottom - corner);
      context.closePath();
      context.fill();
      texture.needsUpdate = true;
    };
    image.src = CHASING50_PHOTO_IMAGE.src;
    return () => {
      image.onload = null;
      texture.dispose();
    };
  }, [texture]);

  return texture;
}

export type Chasing50TrailheadProps = {
  bookRef: RefObject<Chasing50BookHandle | null>;
  interactive: boolean;
  hovered: boolean;
  showBookControl: boolean;
  onRegisterControl: (id: string, control: HTMLButtonElement | null) => void;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
};

export function Chasing50Trailhead({
  bookRef,
  interactive,
  hovered,
  showBookControl,
  onRegisterControl,
  onHoverChange,
  onSelect,
}: Chasing50TrailheadProps) {
  const geometry = useMemo(createTrailSignGeometry, []);
  const texture = useCoverTexture();
  const book = useRef<Group>(null);
  const cover = useRef<Mesh>(null);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useImperativeHandle(bookRef, () => ({
    capture() {
      const mesh = cover.current;
      const group = book.current;
      const anchor = mesh && projectLandmarkPlane(mesh, camera, canvas, CHASING50_COVER_WIDTH, CHASING50_COVER_HEIGHT);
      if (!anchor || !group) return null;
      return { anchor, setLifted: (lifted) => { group.visible = !lifted; } };
    },
  }), [camera, canvas]);

  return (
    <group
      position={[-0.9, 1.2, -5.5]}
      rotation={[0, -0.04, 0]}
      scale={hovered ? 1.15 : 1.12}
      onPointerMove={interactive ? (event) => {
        const aboveGround = event.point.y >= ISLAND_GROUND_INTERACTION_MIN_Y;
        if (aboveGround) event.stopPropagation();
        onHoverChange(aboveGround);
        document.body.style.cursor = aboveGround ? "pointer" : "auto";
      } : undefined}
      onPointerLeave={interactive ? (event) => {
        if (pointerRemainsOnTarget(event)) return;
        onHoverChange(false);
        document.body.style.cursor = "auto";
      } : undefined}
      onClick={interactive ? (event) => {
        if (event.point.y < ISLAND_GROUND_INTERACTION_MIN_Y) return;
        // The sign, ledge and cover share one handler even when their rays overlap.
        event.stopPropagation();
        if (event.delta <= LANDMARK_CLICK_SLOP) onSelect();
      } : undefined}
    >
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </mesh>
      <LandmarkTitle position={[0, TRAIL_SIGN_HEIGHT, TRAIL_SIGN_FACE_Z + 0.001]} size={[1.045, 0.29]} fontSize={0.216} painted>
        {CHASING50_TITLE}
      </LandmarkTitle>
      <mesh position={[0, 0.162, 0.162]} rotation={[1.06, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.075, 0.33, 0.065]} />
        <meshStandardMaterial color="#80664c" roughness={0.92} />
      </mesh>
      <group position={[0.185, 0.422, 0.296]} rotation={[-0.54, 0, 0]}>
        {/* The back board shares the book's lean and the lip catches its bottom edge. */}
        <mesh position={[0, -0.11, -0.069]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.39, 0.036]} />
          <meshStandardMaterial color="#735238" roughness={0.92} />
        </mesh>
        <mesh position={[0, -0.305, 0.014]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.044, 0.162]} />
          <meshStandardMaterial color="#906f4e" roughness={0.92} />
        </mesh>
        <group ref={book}>
          <mesh position={[0, 0, -0.043]} castShadow>
            <boxGeometry args={[CHASING50_COVER_WIDTH, CHASING50_COVER_HEIGHT, 0.018]} />
            <meshStandardMaterial color={CHASING50_COVER_COLOR} roughness={0.95} />
          </mesh>
          <mesh position={[0.008, 0, 0]} castShadow>
            <boxGeometry args={[0.432, 0.564, 0.072]} />
            <meshStandardMaterial color={CHASING50_PAGE_COLOR} roughness={0.95} />
          </mesh>
          <mesh position={[0.008, 0, 0.012]}>
            <boxGeometry args={[0.434, 0.566, 0.004]} />
            <meshStandardMaterial color={CHASING50_PAGE_EDGE_COLOR} roughness={0.95} />
          </mesh>
          <mesh position={[(SPINE_WIDTH - CHASING50_COVER_WIDTH) / 2, 0, 0]}>
            <boxGeometry args={[SPINE_WIDTH, CHASING50_COVER_HEIGHT, 0.068]} />
            <meshStandardMaterial color={CHASING50_COVER_SPINE.color} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0, 0.043]} castShadow>
            <boxGeometry args={[CHASING50_COVER_WIDTH, CHASING50_COVER_HEIGHT, 0.018]} />
            <meshStandardMaterial color={CHASING50_COVER_COLOR} roughness={0.95} />
          </mesh>
          <mesh position={[0, 0, 0.053]} ref={cover}>
            <planeGeometry args={[CHASING50_COVER_WIDTH, CHASING50_COVER_HEIGHT]} />
            <meshBasicMaterial map={texture} toneMapped={false} />
          </mesh>
        </group>
        {showBookControl && (
          <SceneObjectButton
            id="chasing50-book"
            label="Open Chasing 50 journal"
            position={[0, 0, 0.055]}
            enabled={interactive}
            onActivate={onSelect}
            onRegister={onRegisterControl}
          />
        )}
      </group>
    </group>
  );
}
