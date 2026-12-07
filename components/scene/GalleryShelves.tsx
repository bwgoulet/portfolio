import * as THREE from "three";
import { VISUAL_TOKENS } from "@/config/visualTokens";

const { cabinInterior } = VISUAL_TOKENS.scene;
const shelfThickness = 0.045;
const shelfSpacing = 0.32;
const soilHeight = 0.05;
const flatRoll = Math.PI / 2;
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);

const shelfMaterial = new THREE.MeshStandardMaterial({ color: cabinInterior.shelfWood, roughness: 1 });
const bookCovers = {
  russet: new THREE.MeshStandardMaterial({ color: cabinInterior.decorBookA, roughness: 0.95 }),
  olive: new THREE.MeshStandardMaterial({ color: cabinInterior.decorBookB, roughness: 0.95 }),
  slate: new THREE.MeshStandardMaterial({ color: "#596466", roughness: 0.95 }),
};
const pagesMaterial = new THREE.MeshStandardMaterial({ color: "#e6dcc5", roughness: 1 });
const spineBandMaterial = new THREE.MeshStandardMaterial({ color: "#b49b72", roughness: 1 });
const potMaterial = new THREE.MeshStandardMaterial({ color: cabinInterior.decorPot, roughness: 1 });
const soilMaterial = new THREE.MeshStandardMaterial({ color: "#514132", roughness: 1 });
const stemMaterial = new THREE.MeshStandardMaterial({ color: "#687751", roughness: 1 });
const leafMaterials = ["#60794d", "#768a55"].map((color) => new THREE.MeshStandardMaterial({
  color, roughness: 0.95, side: THREE.DoubleSide, flatShading: true,
}));

const potGeometry = new THREE.LatheGeometry([
  new THREE.Vector2(0, 0),
  new THREE.Vector2(0.037, 0),
  new THREE.Vector2(0.043, 0.006),
  new THREE.Vector2(0.052, 0.052),
  new THREE.Vector2(0.052, 0.058),
  new THREE.Vector2(0.046, 0.058),
  new THREE.Vector2(0.045, soilHeight),
], 12);
const stemGeometry = new THREE.CylinderGeometry(0.0017, 0.0024, 1, 6);
const leafGeometry = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(-0.37, 0.32, 0),
  new THREE.Vector3(-0.31, 0.69, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0.31, 0.69, 0),
  new THREE.Vector3(0.37, 0.32, 0),
  new THREE.Vector3(0, 0.47, 0.11),
]);
leafGeometry.setIndex([0, 6, 1, 1, 6, 2, 2, 6, 3, 3, 6, 4, 4, 6, 5, 5, 6, 0]);
leafGeometry.computeVertexNormals();

const plantLeaves = [
  { azimuth: 0.18, reach: 0.027, rise: 0.034, length: 0.063, pitch: 1.02 },
  { azimuth: 1.48, reach: 0.036, rise: 0.044, length: 0.069, pitch: 1.08 },
  { azimuth: 2.63, reach: 0.029, rise: 0.061, length: 0.058, pitch: 0.75 },
  { azimuth: -2.42, reach: 0.031, rise: 0.054, length: 0.071, pitch: 0.83 },
  { azimuth: -1.15, reach: 0.035, rise: 0.039, length: 0.07, pitch: 1.13 },
  { azimuth: 0.87, reach: 0.016, rise: 0.073, length: 0.057, pitch: 0.39 },
];

function Hardcover({ size: [thickness, height, depth], position, cover, roll = 0, yaw = 0 }: {
  size: [number, number, number];
  position: [number, number, number];
  cover: keyof typeof bookCovers;
  roll?: number;
  yaw?: number;
}) {
  const coverThickness = 0.0035;
  const spineDepth = 0.008;
  const pageInset = 0.004;
  const coverOffset = (thickness - coverThickness) / 2;
  const coverDepth = depth - spineDepth;
  const centerY = (thickness * Math.abs(Math.sin(roll)) + height * Math.abs(Math.cos(roll))) / 2;
  const material = bookCovers[cover];

  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <group position={[0, centerY, 0]} rotation={[0, 0, roll]}>
        <mesh
          geometry={boxGeometry}
          material={material}
          position={[0, 0, coverDepth / 2]}
          scale={[thickness, height, spineDepth]}
        />
        {[-coverOffset, coverOffset].map((x) => (
          <mesh
            key={x}
            geometry={boxGeometry}
            material={material}
            position={[x, 0, -spineDepth / 2]}
            scale={[coverThickness, height, coverDepth]}
          />
        ))}
        <mesh
          geometry={boxGeometry}
          material={pagesMaterial}
          position={[0, 0, (pageInset - spineDepth) / 2]}
          scale={[thickness - 2 * coverThickness, height - 2 * pageInset, coverDepth - pageInset]}
        />
        <mesh
          geometry={boxGeometry}
          material={spineBandMaterial}
          position={[0, height * 0.29, depth / 2 + 0.0005]}
          scale={[thickness * 0.58, 0.005, 0.001]}
        />
      </group>
    </group>
  );
}

function PottedPlant() {
  return (
    <group position={[0.15, 0, 0]}>
      <mesh geometry={potGeometry} material={potMaterial} />
      <mesh material={soilMaterial} position={[0, soilHeight + 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.045, 12]} />
      </mesh>
      {plantLeaves.map(({ azimuth, reach, rise, length, pitch }, index) => (
        <group key={azimuth} position={[0, soilHeight, 0]} rotation={[0, azimuth, 0]}>
          <mesh
            geometry={stemGeometry}
            material={stemMaterial}
            position={[0, rise / 2, reach / 2]}
            rotation={[Math.atan2(reach, rise), 0, 0]}
            scale={[1, Math.hypot(reach, rise), 1]}
          />
          <mesh
            geometry={leafGeometry}
            material={leafMaterials[index % leafMaterials.length]}
            position={[0, rise, reach]}
            rotation={[pitch, 0, 0]}
            scale={length}
          />
        </group>
      ))}
    </group>
  );
}

export function GalleryShelves() {
  const lowerBook: [number, number, number] = [0.036, 0.19, 0.086];
  const middleBook: [number, number, number] = [0.028, 0.171, 0.079];

  return (
    <group position={[0.795, 0.92, -0.43]} rotation={[0, -Math.PI / 2, 0]}>
      {[0, -shelfSpacing].map((y) => (
        <mesh key={y} geometry={boxGeometry} material={shelfMaterial} position={[0, y, 0]} scale={[0.634, shelfThickness, 0.11]} receiveShadow />
      ))}
      <group position={[0.11, shelfThickness / 2, 0]}>
        <Hardcover position={[-0.17, 0, 0.002]} size={[0.03, 0.145, 0.077]} cover="russet" />
        <Hardcover position={[-0.136, 0, 0]} size={[0.033, 0.177, 0.084]} cover="slate" />
        <Hardcover position={[-0.104, 0, 0.003]} size={[0.027, 0.151, 0.074]} cover="olive" />
        <Hardcover position={[-0.058, 0, 0.001]} size={[0.025, 0.139, 0.08]} cover="russet" roll={0.29} />
      </group>
      <group position={[0, shelfThickness / 2 - shelfSpacing, 0]}>
        <Hardcover position={[-0.135, 0, 0]} size={lowerBook} cover="olive" roll={flatRoll} yaw={0.045} />
        <Hardcover position={[-0.126, lowerBook[0], 0]} size={middleBook} cover="russet" roll={flatRoll} yaw={-0.055} />
        <Hardcover position={[-0.137, lowerBook[0] + middleBook[0], 0.001]} size={[0.021, 0.145, 0.072]} cover="slate" roll={flatRoll} yaw={0.04} />
        <PottedPlant />
      </group>
    </group>
  );
}
