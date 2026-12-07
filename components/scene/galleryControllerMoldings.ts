import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  Path, Raycaster, Shape, Vector2, Vector3,
} from "three";

const GRAY_CONTROLS = "Gris.001";
const MARKS = [
  { letter: "Y", material: GRAY_CONTROLS, x: 1.48, z: -1.184, size: 0.17, yaw: 0.08 },
  { letter: "X", material: GRAY_CONTROLS, x: 2.195, z: -0.729, size: 0.17, yaw: -0.08 },
  { letter: "B", material: "Rojo.001", x: 1.042, z: -0.323, size: 0.16, yaw: 0 },
  { letter: "C", material: "Amarillo.001", x: 0.85, z: 0.563, size: 0.235, yaw: 0 },
] as const;

function markShape(letter: typeof MARKS[number]["letter"]) {
  if (letter === "X" || letter === "Y") {
    const points = letter === "X"
      ? [[-0.45, 0.5], [-0.17, 0.5], [0, 0.215], [0.17, 0.5], [0.45, 0.5], [0.145, 0],
        [0.45, -0.5], [0.17, -0.5], [0, -0.215], [-0.17, -0.5], [-0.45, -0.5], [-0.145, 0]]
      : [[-0.46, 0.5], [-0.18, 0.5], [0, 0.145], [0.18, 0.5], [0.46, 0.5],
        [0.125, -0.1], [0.125, -0.5], [-0.125, -0.5], [-0.125, -0.1]];
    return new Shape(points.map(([x, y]) => new Vector2(x, y)));
  }

  const shape = new Shape();
  if (letter === "C") {
    shape.absarc(0, 0, 0.5, Math.PI / 4, 7 * Math.PI / 4, false);
    shape.lineTo(0.265 * Math.SQRT1_2, -0.265 * Math.SQRT1_2);
    shape.absarc(0, 0, 0.265, 7 * Math.PI / 4, Math.PI / 4, true);
    shape.closePath();
    return shape;
  }

  shape.moveTo(-0.38, -0.5).lineTo(-0.38, 0.5).lineTo(0.07, 0.5);
  shape.quadraticCurveTo(0.42, 0.5, 0.42, 0.23).quadraticCurveTo(0.42, 0.08, 0.28, 0.02);
  shape.quadraticCurveTo(0.47, -0.04, 0.47, -0.23).quadraticCurveTo(0.47, -0.5, 0.09, -0.5);
  shape.closePath();
  for (const y of [0.21, -0.2]) {
    const opening = new Path();
    opening.moveTo(-0.14, y + 0.09).lineTo(0.04, y + 0.09);
    opening.quadraticCurveTo(0.205, y + 0.09, 0.205, y).quadraticCurveTo(0.205, y - 0.09, 0.04, y - 0.09);
    opening.lineTo(-0.14, y - 0.09).closePath();
    shape.holes.push(opening);
  }
  return shape;
}

type SurfaceHeight = (x: number, z: number) => number | undefined;

function makeRaisedMark(mark: typeof MARKS[number], surface: SurfaceHeight) {
  const geometry = new ExtrudeGeometry(markShape(mark.letter), {
    depth: 0.008,
    bevelSize: 0.014,
    bevelThickness: 0.002,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geometry.scale(mark.size, mark.size, 1).rotateX(-Math.PI / 2).rotateY(mark.yaw).translate(mark.x, 0, mark.z);
  const positions = geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i += 1) {
    const height = surface(positions.getX(i), positions.getZ(i));
    if (height === undefined) {
      geometry.dispose();
      return;
    }
    positions.setY(i, positions.getY(i) + height);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function makeStickRidges(surface: SurfaceHeight) {
  const segments = 36;
  const profile = [[-0.01, -0.001], [-0.005, 0.007], [0.005, 0.007], [0.01, -0.001]];
  const positions: number[] = [];
  const indices: number[] = [];

  for (const radius of [0.082, 0.155, 0.225]) {
    const start = positions.length / 3;
    for (let i = 0; i < segments; i += 1) {
      const angle = (i / segments) * 2 * Math.PI;
      for (const [offset, rise] of profile) {
        const x = -1.582 + Math.cos(angle) * (radius + offset);
        const z = -0.595 + Math.sin(angle) * (radius + offset);
        const height = surface(x, z);
        if (height === undefined) return;
        positions.push(x, height + rise, z);
      }
      const section = start + i * profile.length;
      const next = start + ((i + 1) % segments) * profile.length;
      for (let j = 0; j < profile.length - 1; j += 1) {
        indices.push(section + j, next + j, next + j + 1, section + j, next + j + 1, section + j + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addControllerMoldings(holder: Group, model: Group) {
  holder.updateWorldMatrix(true, true);
  const world = holder.matrixWorld.clone();
  const inverse = world.clone().invert();
  // The pickup holder uses +Y for the controller face and -Z for its top edge.
  const ray = new Raycaster(undefined, new Vector3(0, -1, 0).transformDirection(world));
  const details = new Group();
  const meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  const controls = model.getObjectsByProperty("isMesh", true);
  const findControl = (name: string) => controls.find(
    (part): part is Mesh<BufferGeometry, MeshStandardMaterial> =>
      part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.name === name,
  );

  function surface(mesh: Mesh): SurfaceHeight {
    const heights = new Map<string, number | undefined>();
    return (x, z) => {
      const key = `${x.toFixed(5)},${z.toFixed(5)}`;
      if (!heights.has(key)) {
        ray.ray.origin.set(x, 3, z).applyMatrix4(world);
        const hit = ray.intersectObject(mesh, false)[0];
        heights.set(key, hit?.point.applyMatrix4(inverse).y);
      }
      return heights.get(key);
    };
  }

  function addDetail(mesh: Mesh<BufferGeometry, MeshStandardMaterial>, geometry: BufferGeometry | undefined, tone: number) {
    if (!geometry) return;
    const color = mesh.material.color.clone().multiplyScalar(tone);
    const material = new MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.2, roughness: 0.52, metalness: 0.12,
    });
    const detail = new Mesh(geometry, material);
    detail.raycast = () => {};
    meshes.push(detail);
    details.add(detail);
  }

  for (const mark of MARKS) {
    const button = findControl(mark.material);
    if (button) addDetail(button, makeRaisedMark(mark, surface(button)), 0.6);
  }
  const stick = findControl(GRAY_CONTROLS);
  if (stick) addDetail(stick, makeStickRidges(surface(stick)), 0.93);
  holder.add(details);

  return () => {
    holder.remove(details);
    for (const detail of meshes) {
      detail.geometry.dispose();
      detail.material.dispose();
    }
  };
}
