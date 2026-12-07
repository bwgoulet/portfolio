"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, RepeatWrapping,
} from "three";
import { PALETTE } from "@/config/sceneConfig";
import { FOREST_FLOOR_CENTER_Z, ISLAND_BANK, LAKE_LEVEL } from "./forestFloor";

const SHORE_RADIUS = MathUtils.lerp(
  ISLAND_BANK.innerRadius,
  ISLAND_BANK.outerRadius,
  (ISLAND_BANK.innerHeight - LAKE_LEVEL) / (ISLAND_BANK.innerHeight - ISLAND_BANK.outerHeight),
);

const vertexShader = /* glsl */ `
  varying vec3 vLakePosition;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vLakePosition = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D ripples;
  uniform float elapsed;
  uniform float islandCenterZ;
  uniform float shoreRadius;
  uniform vec3 shallowColor;
  uniform vec3 deepColor;
  uniform vec3 horizonColor;
  varying vec3 vLakePosition;

  void main() {
    vec2 lake = vLakePosition.xz;
    vec2 island = lake - vec2(0.0, islandCenterZ);
    float shoreDistance = max(length(island) - shoreRadius, island.y);
    float shallow = 1.0 - smoothstep(-0.1, 4.9, shoreDistance);

    vec3 toEye = cameraPosition - vLakePosition;
    float distanceToEye = length(toEye);
    vec3 viewDirection = toEye / max(distanceToEye, 0.001);
    float grazing = 1.0 - clamp(viewDirection.y, 0.0, 1.0);
    float haze = smoothstep(36.0, 245.0, distanceToEye);

    vec2 waveUv = lake * vec2(0.105, 0.24) + elapsed * vec2(0.007, -0.011);
    vec2 wave = texture2D(ripples, waveUv).rg * 2.0 - 1.0;
    float rippleFade = 1.0 - smoothstep(38.0, 115.0, distanceToEye);
    float rippleStrength = rippleFade * mix(1.0, 1.08, shallow);
    vec3 normal = normalize(vec3(wave.x * 0.25 * rippleStrength, 1.0, wave.y * 0.35 * rippleStrength));
    vec3 halfLight = normalize(viewDirection + vec3(0.36, 0.38, -0.85));
    float glint = pow(max(dot(normal, halfLight), 0.0), 13.0) * 0.085 * rippleStrength;
    // Break up the shoreline sheen using both channels of the existing ripple sample.
    float crest = smoothstep(0.04, 0.36, wave.y - 0.45 * wave.x);
    glint *= mix(1.0, 0.36 + 0.98 * crest, shallow * rippleFade);

    vec3 water = mix(deepColor, shallowColor, 0.85 * shallow);
    water *= 1.0 + wave.y * 0.30 * rippleStrength;
    water += vec3(1.0, 0.86, 0.68) * glint;
    water = mix(water, horizonColor, haze + (1.0 - haze) * grazing * grazing * 0.08);
    gl_FragColor = vec4(water, 1.0);
    #include <colorspace_fragment>
  }
`;

function createRippleTexture() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * Math.PI * 2;
      const v = y / size * Math.PI * 2;
      const index = (y * size + x) * 4;
      pixels[index] = 128 + Math.round(23 * Math.sin(2 * u + 3 * v) + 12 * Math.sin(5 * u - 2 * v));
      pixels[index + 1] = 128 + Math.round(27 * Math.sin(u + 5 * v) + 15 * Math.sin(3 * u - 7 * v));
      pixels[index + 2] = 255;
      pixels[index + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function LakeSurface({ active, reducedMotion }: { active: boolean; reducedMotion: boolean }) {
  const uniforms = useMemo(() => ({
    ripples: { value: createRippleTexture() },
    elapsed: { value: 0 },
    islandCenterZ: { value: FOREST_FLOOR_CENTER_Z },
    shoreRadius: { value: SHORE_RADIUS },
    shallowColor: { value: new Color(PALETTE.oceanShallow) },
    deepColor: { value: new Color(PALETTE.oceanDeep) },
    horizonColor: { value: new Color(PALETTE.skyBottom) },
  }), []);

  useEffect(() => () => uniforms.ripples.value.dispose(), [uniforms]);
  useEffect(() => {
    if (reducedMotion) uniforms.elapsed.value = 0;
  }, [reducedMotion, uniforms]);
  useFrame(({ clock }) => {
    if (active && !reducedMotion) uniforms.elapsed.value = clock.getElapsedTime();
  });

  return (
    <mesh position={[0, LAKE_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1800, 1800]} />
      <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} toneMapped={false} />
    </mesh>
  );
}
