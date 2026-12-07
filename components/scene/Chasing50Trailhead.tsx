"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh } from "three";
import { ISLAND_GROUND_INTERACTION_MIN_Y } from "@/config/sceneConfig";
import { VISUAL_TOKENS } from "@/config/visualTokens";
import {
  CHASING50_COVER_COLOR,
  CHASING50_COVER_HEIGHT,
  CHASING50_COVER_INK,
  CHASING50_COVER_RATIO,
  CHASING50_COVER_WIDTH,
  CHASING50_PHOTO,
  CHASING50_PHOTO_IMAGE,
  CHASING50_TITLE,
  CHASING50_TITLE_CENTER,
  CHASING50_TITLE_SIZE,
  type Chasing50BookHandle,
} from "./chasing50Cover";
import { LandmarkTitle } from "./LandmarkTitle";
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from "./landmarkPointer";
import { projectLandmarkPlane } from "./landmarkProjection";
import { SceneObjectButton } from "./SceneObjectButton";
import { createTrailSignGeometry, TRAIL_SIGN_FACE_Z, TRAIL_SIGN_HEIGHT } from "./trailGeometry";

function useCoverTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    const width = canvas.width = 384;
    const height = canvas.height = width / CHASING50_COVER_RATIO;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = CHASING50_COVER_COLOR;
      context.fillRect(0, 0, width, height);
      context.fillStyle = CHASING50_COVER_INK;
      context.font = `700 ${width * CHASING50_TITLE_SIZE}px Georgia`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(CHASING50_TITLE, width / 2, height * CHASING50_TITLE_CENTER);
      context.fillStyle = "#233a2e";
      context.fillRect(0, 0, 12, height);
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
      const width = canvas.width * CHASING50_PHOTO.width;
      const height = canvas.height * CHASING50_PHOTO.height;
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const sourceWidth = width / scale;
      const sourceHeight = height / scale;
      context.drawImage(
        image,
        (image.naturalWidth - sourceWidth) / 2,
        (image.naturalHeight - sourceHeight) / 2,
        sourceWidth,
        sourceHeight,
        canvas.width * CHASING50_PHOTO.left,
        canvas.height * CHASING50_PHOTO.top,
        width,
        height,
      );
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
        // The sign, shelf and cover share one handler even when their rays overlap.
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
      <mesh position={[0, 0.225, 0.26]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.07, 0.58]} />
        <meshStandardMaterial color={VISUAL_TOKENS.typography.signFace} roughness={0.92} />
      </mesh>
      <group position={[0, 0.51, 0.29]} rotation={[-0.58, 0.24, -0.045]}>
        <group ref={book}>
          <mesh position={[0, 0, -0.043]} castShadow>
            <boxGeometry args={[CHASING50_COVER_WIDTH, CHASING50_COVER_HEIGHT, 0.018]} />
            <meshStandardMaterial color={CHASING50_COVER_COLOR} roughness={0.95} />
          </mesh>
          <mesh position={[0.008, 0, 0]} castShadow>
            <boxGeometry args={[0.44, 0.565, 0.072]} />
            <meshStandardMaterial color={CHASING50_COVER_INK} roughness={0.95} />
          </mesh>
          <mesh position={[-0.226, 0, 0]}>
            <boxGeometry args={[0.025, CHASING50_COVER_HEIGHT, 0.092]} />
            <meshStandardMaterial color={CHASING50_COVER_COLOR} roughness={0.95} />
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
