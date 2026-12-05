'use client';

import { useEffect, useMemo } from 'react';
import {
  BoxGeometry, CylinderGeometry, DataTexture, ExtrudeGeometry, LinearFilter, LinearMipmapLinearFilter,
  MeshStandardMaterial, Shape, Vector2
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from '@/config/sceneConfig';
import { VISUAL_TOKENS } from '@/config/visualTokens';
import { LandmarkTitle } from './LandmarkTitle';

const { cabin } = VISUAL_TOKENS.scene;
const WINDOW_CENTERS = [-0.446, 0.446];
const DOOR_OPENING_HALF_WIDTH = 0.218;
const DOOR_OPENING_TOP = 0.67;
const SIGN_Y = 0.899;
const SIGN_FACE_Z = 0.59;

// Positions follow box dimensions in cabin-local coordinates.
type Box = [width: number, height: number, depth: number, x: number, y: number, z: number];

function boxTriangles([width, height, depth, x, y, z]: Box) {
  const box = new BoxGeometry(width, height, depth);
  const triangles = box.toNonIndexed();
  box.dispose();
  return triangles.translate(x, y, z);
}

function extrude(points: [number, number][], depth: number) {
  const outline = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 1 });
}

function createExterior() {
  const frontSideWidth = 0.675 - DOOR_OPENING_HALF_WIDTH;
  const frontSideCenter = DOOR_OPENING_HALF_WIDTH + frontSideWidth / 2;
  const walls = [
    boxTriangles([1.35, 0.8, 0.86, 0, 0.52, -0.12]),
    boxTriangles([frontSideWidth, 0.8, 0.24, -frontSideCenter, 0.52, 0.43]),
    boxTriangles([frontSideWidth, 0.8, 0.24, frontSideCenter, 0.52, 0.43]),
    boxTriangles([DOOR_OPENING_HALF_WIDTH * 2, 0.92 - DOOR_OPENING_TOP, 0.24, 0, 0.795, 0.43]),
    extrude([[-0.675, 0.92], [0.675, 0.92], [0.675, 1.12], [0, 1.55], [-0.675, 1.12]], 1.1)
      .translate(0, 0, -0.55),
  ];
  const siding = mergeGeometries(walls);
  walls.forEach((geometry) => geometry.dispose());

  // A common height coordinate carries the lap joints through the wall and gable.
  const positions = siding.getAttribute('position');
  const uv = siding.getAttribute('uv');
  for (let index = 0; index < positions.count; index++) {
    uv.setXY(index, 0.5, positions.getY(index) / 1.6);
  }
  const lapPixels = new Uint8Array(128 * 4);
  for (let row = 0; row < 128; row++) {
    const course = Math.floor(row / 10);
    const tone = row % 10 === 0 ? 167 : 255 - (course % 3) * 8;
    lapPixels.set([tone, tone, tone, 255], row * 4);
  }
  const lapSiding = new DataTexture(lapPixels, 1, 128);
  lapSiding.magFilter = LinearFilter;
  lapSiding.minFilter = LinearMipmapLinearFilter;
  lapSiding.generateMipmaps = true;
  lapSiding.needsUpdate = true;

  const roof = extrude([
    [-0.86, 0.99], [0, 1.54], [0.86, 0.99],
    [0.86, 1.06], [0, 1.61], [-0.86, 1.06],
  ], 1.52).translate(0, 0, -0.76);

  const trimPieces: Box[] = [
    [0.09, 0.82, 0.09, -0.651, 0.55, 0.53],
    [0.09, 0.82, 0.09, 0.651, 0.55, 0.53],
    [0.052, 0.61, 0.11, -DOOR_OPENING_HALF_WIDTH - 0.026, 0.365, 0.575],
    [0.052, 0.61, 0.11, DOOR_OPENING_HALF_WIDTH + 0.026, 0.365, 0.575],
    [0.54, 0.055, 0.11, 0, DOOR_OPENING_TOP + 0.0275, 0.575],
    [0.5, 0.026, 0.17, 0, 0.052, 0.566],
    [0.09, 0.055, 1.37, -0.741, 1.037, 0],
    [0.09, 0.055, 1.37, 0.741, 1.037, 0],
  ];
  for (const x of WINDOW_CENTERS) {
    trimPieces.push(
      [0.036, 0.19, 0.09, x - 0.112, 0.52, 0.575],
      [0.036, 0.19, 0.09, x + 0.112, 0.52, 0.575],
      [0.26, 0.032, 0.09, x, 0.631, 0.575],
      [0.28, 0.035, 0.134, x, 0.409, 0.582],
    );
  }
  const trimParts = trimPieces.map(boxTriangles);
  const trim = mergeGeometries(trimParts);
  trimParts.forEach((geometry) => geometry.dispose());

  const foundationParts = ([
    [1.55, 0.19, 0.9, 0, 0.055, -0.14],
    [0.47, 0.19, 0.37, -0.54, 0.055, 0.495],
    [0.47, 0.19, 0.37, 0.54, 0.055, 0.495],
    [0.73, 0.082, 0.37, 0, -0.013, 0.81],
  ] satisfies Box[]).map(boxTriangles);
  const foundation = mergeGeometries(foundationParts);
  foundationParts.forEach((geometry) => geometry.dispose());
  const glass = new MeshStandardMaterial({
    color: cabin.windowGlass, emissive: cabin.windowGlow, emissiveIntensity: 0.46, roughness: 0.42
  });
  const fastener = new CylinderGeometry(0.012, 0.014, 0.008, 6).rotateX(Math.PI / 2);
  const fastenerMaterial = new MeshStandardMaterial({
    color: cabin.signFastener, roughness: 0.62, metalness: 0.15
  });

  return { siding, lapSiding, roof, trim, foundation, glass, fastener, fastenerMaterial };
}

export function CabinExterior() {
  const surfaces = useMemo(createExterior, []);
  useEffect(() => () => {
    Object.values(surfaces).forEach((surface) => surface.dispose());
  }, [surfaces]);

  return (
    <>
      <mesh geometry={surfaces.foundation} castShadow receiveShadow>
        <meshStandardMaterial color={cabin.base} roughness={1} flatShading />
      </mesh>
      <mesh geometry={surfaces.siding} castShadow receiveShadow>
        <meshStandardMaterial color={cabin.siding} map={surfaces.lapSiding} roughness={0.92} flatShading />
      </mesh>
      <mesh geometry={surfaces.roof} castShadow>
        <meshStandardMaterial attach="material-0" color={cabin.fascia} roughness={0.88} flatShading />
        <meshStandardMaterial attach="material-1" color={PALETTE.cabinRoof} roughness={0.94} flatShading />
      </mesh>
      <mesh geometry={surfaces.trim}>
        <meshStandardMaterial color={cabin.trim} roughness={0.86} flatShading />
      </mesh>
      <mesh position={[0.54, 1.18, -0.14]} rotation={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.18, 0.5, 0.18]} />
        <meshStandardMaterial color={cabin.chimney} flatShading />
      </mesh>
      <mesh position={[0, 0.024, 0.653]} receiveShadow>
        <boxGeometry args={[0.65, 0.072, 0.38]} />
        <meshStandardMaterial color={cabin.porch} roughness={0.94} flatShading />
      </mesh>
      <mesh position={[0, 0.37, 0.312]}>
        <planeGeometry args={[DOOR_OPENING_HALF_WIDTH * 2, 0.6]} />
        <meshStandardMaterial color={cabin.doorRecess} roughness={1} />
      </mesh>

      {WINDOW_CENTERS.map((x) => (
        <mesh key={x} position={[x, 0.52, 0.554]} material={surfaces.glass}>
          <planeGeometry args={[0.196, 0.19]} />
        </mesh>
      ))}

      <mesh position={[0, SIGN_Y, SIGN_FACE_Z - 0.022]}>
        <boxGeometry args={[0.73, 0.136, 0.044]} />
        <meshStandardMaterial color={cabin.signWood} roughness={0.88} />
      </mesh>
      {[-0.31, 0.31].map((x) => (
        <mesh
          key={x}
          position={[x, SIGN_Y, SIGN_FACE_Z + 0.002]}
          geometry={surfaces.fastener}
          material={surfaces.fastenerMaterial}
        />
      ))}
      <LandmarkTitle position={[0, SIGN_Y, SIGN_FACE_Z + 0.001]} size={[0.55, 0.13]} fontSize={0.134} painted>
        Gallery
      </LandmarkTitle>
    </>
  );
}
