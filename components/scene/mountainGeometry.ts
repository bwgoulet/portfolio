import {
  Box3, BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh,
  MeshStandardMaterial, Vector3,
} from "three";
import type { Object3D } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const GRANITE = new Color("#667e8d");
const SHADED_GRANITE = new Color("#354d63");
const MAP_BACKING = new Color("#606e79");
const SUMMIT = new Color("#a6b4bf");
const LOWER_ROCK = new Color("#5c6b73");
const SUNLIT_EDGE = new Color("#a59e91");

function tintFacets(geometry: BufferGeometry, base: Color, preserveMapBacking = false) {
  geometry.computeVertexNormals();
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const colors = new Float32BufferAttribute(positions.count * 3, 3);
  const color = new Color();

  for (let index = 0; index < positions.count; index += 3) {
    const x = (positions.getX(index) + positions.getX(index + 1) + positions.getX(index + 2)) / 3;
    const y = (positions.getY(index) + positions.getY(index + 1) + positions.getY(index + 2)) / 3;
    const z = (positions.getZ(index) + positions.getZ(index + 1) + positions.getZ(index + 2)) / 3;
    const facing = normals.getX(index);
    const sideFace = MathUtils.smoothstep(-facing, 0.04, 0.82);
    const sunlit = MathUtils.smoothstep(facing + normals.getY(index) * 0.36, 0.38, 0.95)
      * MathUtils.smoothstep(y, 4.9, 7.2);
    const mapArea = preserveMapBacking
      ? (1 - MathUtils.smoothstep(Math.abs(x + 0.5), 2.6, 4))
        * MathUtils.smoothstep(y, 1.4, 2.7)
        * (1 - MathUtils.smoothstep(y, 5.1, 6.3))
      : 0;

    // Broad mineral bands are strongest at the waterline and recede behind the map.
    const strata = Math.sin(y * 5.8 + x * 0.49 + z * 0.72) * 0.073
      + Math.sin(x * 2.05 - z * 1.4) * 0.036;
    const baseVariation = (1 - MathUtils.smoothstep(y, 0.8, 3.2)) * (1 - mapArea);
    color.copy(base)
      .lerp(SHADED_GRANITE, sideFace * 0.88)
      .lerp(SUNLIT_EDGE, sunlit * 0.33)
      .multiplyScalar(1 + strata * baseVariation)
      .lerp(MAP_BACKING, mapArea * 0.96);
    for (let corner = 0; corner < 3; corner++) {
      colors.setXYZ(index + corner, color.r, color.g, color.b);
    }
  }
  geometry.setAttribute("color", colors);
}

function foothill(ridge: [number, number, number], outline: [number, number, number][]) {
  const triangles = outline.flatMap((point, index) => [
    ...ridge, ...point, ...outline[(index + 1) % outline.length],
  ]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(triangles, 3));
  tintFacets(geometry, LOWER_ROCK);
  return geometry;
}

export function createMountainGeometry(source: Object3D) {
  source.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(source);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const scale = 14 / Math.max(size.x, size.z, 1);
  const facets: BufferGeometry[] = [];

  source.traverse((child) => {
    if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial)) return;

    const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geometry.applyMatrix4(child.matrixWorld);
    geometry.translate(-center.x, -bounds.min.y, -center.z);
    geometry.scale(scale, scale, scale);
    const positions = geometry.getAttribute("position");

    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index);
      const y = positions.getY(index);
      const z = positions.getZ(index);
      // Keep the bridge landing and lower rock behind the map at their original positions.
      const crest = MathUtils.smoothstep(y, 5.95, 10.8);
      const westSlope = 1 - MathUtils.smoothstep(x, -2.2, 1.2);
      const ridgeBand = MathUtils.smoothstep(y, 6.1, 7.6) * (1 - MathUtils.smoothstep(y, 8.15, 9.4));
      const shoulder = ridgeBand * (1 - MathUtils.smoothstep(Math.abs(x + 2.42), 0.18, 1.1));
      const saddle = ridgeBand * (1 - MathUtils.smoothstep(Math.abs(x + 1.22), 0.15, 0.88));
      const eastRidge = ridgeBand * MathUtils.smoothstep(x, 1.1, 2.55);
      positions.setXYZ(
        index,
        x + 1.62 * crest - 0.55 * shoulder + 0.6 * eastRidge,
        y - (0.69 + 0.49 * westSlope) * crest + 0.69 * shoulder - 0.68 * saddle + 0.29 * eastRidge,
        z - 0.58 * crest - 0.21 * eastRidge,
      );
    }

    const { r, g, b } = child.material.color;
    const base = r > 0.8 && g > 0.8 && b > 0.8 ? SUMMIT : g > 0.4 ? LOWER_ROCK : GRANITE;
    tintFacets(geometry, base, true);
    facets.push(geometry);
  });

  // Keep the new shore facets to either side of the bridge landing.
  facets.push(
    foothill([-6.35, 2.12, -0.5], [
      [-8.25, -0.15, -1.6], [-7.8, -0.15, 0.45], [-6.35, -0.15, 1.15],
      [-3.9, -0.15, 0.85], [-4.1, -0.15, -1.45],
    ]),
    foothill([5.52, 2.14, -0.45], [
      [3.8, -0.15, -1.4], [3.9, -0.15, 0.87], [6.55, -0.15, 1.38],
      [8.35, -0.15, -0.14], [7.6, -0.15, -1.65],
    ]),
    foothill([7.08, 0.97, 0.28], [
      [5.8, -0.15, 0.19], [6.5, -0.15, 1.45], [7.8, -0.15, 1.12],
      [8.58, -0.15, 0.1], [7.92, -0.15, -0.35],
    ]),
  );

  const geometry = mergeGeometries(facets);
  facets.forEach((facet) => facet.dispose());
  return geometry;
}
