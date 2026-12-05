'use client';

import { useMemo } from 'react';
import { SRGBColorSpace } from 'three';
import { VISUAL_TOKENS } from '@/config/visualTokens';

type LandmarkTitleProps = {
  children: string;
  position: [number, number, number];
  size: [number, number];
  fontSize: number;
};

export function LandmarkTitle({ children, position, size, fontSize }: LandmarkTitleProps) {
  const [width, height] = size;
  const canvas = useMemo(() => {
    const { family, weight, signInk } = VISUAL_TOKENS.typography;
    const image = document.createElement('canvas');
    const pixelsPerUnit = Math.min(512 / width, 128 / height);
    image.width = Math.ceil(width * pixelsPerUnit);
    image.height = Math.ceil(height * pixelsPerUnit);
    const context = image.getContext('2d');
    if (!context) return image;

    context.font = `${weight} ${fontSize * pixelsPerUnit}px ${family}`;
    context.textAlign = 'center';
    context.fillStyle = signInk;
    const metrics = context.measureText(children);
    const baseline = (image.height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    context.fillText(children, image.width / 2, baseline, image.width * 0.94);
    return image;
  }, [children, fontSize, height, width]);

  return (
    <mesh position={position}>
      <planeGeometry args={size} />
      <meshBasicMaterial toneMapped={false} transparent depthWrite={false}>
        <canvasTexture attach="map" args={[canvas]} colorSpace={SRGBColorSpace} />
      </meshBasicMaterial>
    </mesh>
  );
}
