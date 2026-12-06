'use client';

import { useMemo } from 'react';
import { SRGBColorSpace } from 'three';
import { VISUAL_TOKENS } from '@/config/visualTokens';

type LandmarkTitleProps = {
  children: string;
  position: [number, number, number];
  size: [number, number];
  fontSize: number;
  painted?: boolean;
};

export function LandmarkTitle({ children, position, size, fontSize, painted = false }: LandmarkTitleProps) {
  const [width, height] = size;
  const canvas = useMemo(() => {
    const typography = VISUAL_TOKENS.typography;
    const { family, weight, signInk } = painted ? typography.paintedSign : typography;
    const image = document.createElement('canvas');
    const pixelsPerUnit = Math.min(512 / width, 128 / height);
    image.width = Math.ceil(width * pixelsPerUnit);
    image.height = Math.ceil(height * pixelsPerUnit);
    const context = image.getContext('2d');
    if (!context) return image;

    const fontPixels = fontSize * pixelsPerUnit;
    context.font = `${weight} ${fontPixels}px ${family}`;
    if (painted) context.letterSpacing = `${typography.paintedSign.tracking * fontPixels}px`;
    context.textAlign = 'center';
    context.fillStyle = signInk;
    const metrics = context.measureText(children);
    const baseline = (image.height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    context.fillText(children, image.width / 2, baseline, image.width * 0.94);
    return image;
  }, [children, fontSize, height, painted, width]);

  const lettering = <canvasTexture attach="map" args={[canvas]} colorSpace={SRGBColorSpace} />;

  return (
    <mesh position={position}>
      <planeGeometry args={size} />
      {painted ? (
        <meshStandardMaterial roughness={0.94} transparent depthWrite={false}>
          {lettering}
        </meshStandardMaterial>
      ) : (
        <meshBasicMaterial toneMapped={false} transparent depthWrite={false}>
          {lettering}
        </meshBasicMaterial>
      )}
    </mesh>
  );
}
