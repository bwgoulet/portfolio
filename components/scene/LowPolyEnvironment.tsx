"use client";

import {
  ISLAND_GROUND_INTERACTION_MIN_Y,
  PALETTE,
  SCENE_ANCHORS,
  SCENE_QUALITY_PRESETS,
  type SceneQualityTier,
} from "@/config/sceneConfig";
import { VISUAL_TOKENS } from "@/config/visualTokens";
import { Clone, useGLTF, useTexture } from "@react-three/drei";
import type { RefObject } from "react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import type { Group } from "three";
import type { InteractiveTarget } from "./types";
import { SceneObjectButton } from "./SceneObjectButton";
import { EXPERIENCE_ENTRIES } from "./experienceData";
import {
  createExperiencePatch,
  EXPERIENCE_PATCH_HEIGHT,
  EXPERIENCE_PATCH_WIDTH,
  projectExperiencePatch,
  type ExperiencePatchesHandle,
} from "./experiencePatch";
import {
  CLEARING_PINES,
  FOREST_FLOOR_CENTER_Z,
  FOREST_PINES,
  createForestFloor,
  createIslandBank,
  type PinePlacement,
} from "./forestFloor";
import { LakeSurface } from "./LakeSurface";
import { LandmarkTitle } from "./LandmarkTitle";
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from "./landmarkPointer";
import { createMountainGeometry } from "./mountainGeometry";
import { createBridgeGeometry, createTrailSignGeometry, TRAIL_SIGN_FACE_Z, TRAIL_SIGN_HEIGHT } from "./trailGeometry";
import { UnitedStatesMap } from "./UnitedStatesMap";

const environmentPalette = VISUAL_TOKENS.scene.environment;
const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? "pointer" : "auto";
};

const isAboveIslandGround = (worldY: number) =>
  worldY >= ISLAND_GROUND_INTERACTION_MIN_Y;

const clearTextureSlot = (material: THREE.Material, slot: string) => {
  if (!(slot in material)) return;
  (material as THREE.Material & Record<string, unknown>)[slot] = null;
};

const stripMaterialToDiffuseMap = (material: THREE.Material) => {
  if (
    !(material instanceof THREE.MeshStandardMaterial) &&
    !(material instanceof THREE.MeshLambertMaterial)
  )
    return material;
  const nextMaterial = material.clone();
  [
    "normalMap",
    "bumpMap",
    "displacementMap",
    "roughnessMap",
    "metalnessMap",
    "aoMap",
    "emissiveMap",
    "alphaMap",
  ].forEach((slot) => clearTextureSlot(nextMaterial, slot));
  nextMaterial.needsUpdate = true;
  return nextMaterial;
};

const forceDiffuseOnlyOnSceneMaterials = (scene: THREE.Object3D) => {
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (Array.isArray(child.material)) {
      child.material = child.material.map(stripMaterialToDiffuseMap);
      return;
    }
    child.material = stripMaterialToDiffuseMap(child.material);
  });
};

const updateModelHoverState = (
  scene: THREE.Object3D,
  hovered: boolean,
  hoveredEmissiveIntensity: number,
  idleEmissiveIntensity: number,
  hoveredEmissiveColor: string,
  idleEmissiveColor: string
) => {
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      material.emissive.set(hovered ? hoveredEmissiveColor : idleEmissiveColor);
      material.emissiveIntensity = hovered
        ? hoveredEmissiveIntensity
        : idleEmissiveIntensity;
      material.needsUpdate = true;
    });
  });
};

function Tree({
  position,
  scale = 1,
  shadows,
}: {
  position: [number, number, number];
  scale?: number;
  shadows: boolean;
}) {
  const pineGltf = useGLTF("/models/Pine.glb");
  const pineModel = useMemo(() => {
    const pineScene = pineGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(pineScene);
    pineScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        // Repeated decorative foliage is deliberately not a shadow caster.
        child.castShadow = false;
        child.receiveShadow = shadows;
      }
    });
    pineScene.updateMatrixWorld(true);
    const pineBounds = new THREE.Box3().setFromObject(pineScene);
    const pineCenter = pineBounds.getCenter(new THREE.Vector3());
    pineScene.position.x -= pineCenter.x;
    pineScene.position.z -= pineCenter.z;
    pineScene.position.y -= pineBounds.min.y;
    return pineScene;
  }, [pineGltf.scene, shadows]);

  return (
    <group position={position} scale={scale}>
      <primitive object={pineModel} />
    </group>
  );
}

type CampfireExperienceProps = {
  interactiveEnabled: boolean;
  detailInteractiveEnabled: boolean;
  showDetailControls: boolean;
  hovered: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: (target: InteractiveTarget) => void;
  onDetailSelect: (entryId: string) => void;
  onDetailControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  activeEntryId: string | null;
  patchesRef: RefObject<ExperiencePatchesHandle | null>;
};

function CampfireExperience({
  interactiveEnabled,
  detailInteractiveEnabled,
  showDetailControls,
  hovered,
  onHoverChange,
  onClick,
  onDetailSelect,
  onDetailControlRegister,
  activeEntryId,
  patchesRef,
}: CampfireExperienceProps) {
  const [hoveredPatchId, setHoveredPatchId] = useState<string | null>(null);
  const patchMeshes = useRef<Record<string, THREE.Mesh | null>>({});
  const bonfireGltf = useGLTF("/models/Bonfire.glb");
  const treeStumpGltf = useGLTF("/models/Tree stump.glb");
  const logoTextures = useTexture(
    EXPERIENCE_ENTRIES.map((entry) => entry.placeholderImageSrc)
  );
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const patches = useMemo(() => logoTextures.map((logo, index) => {
    const patch = createExperiencePatch(logo.image as HTMLImageElement, EXPERIENCE_ENTRIES[index].id);
    patch.texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return patch;
  }), [gl, logoTextures]);
  useEffect(() => () => patches.forEach(({ texture }) => texture.dispose()), [patches]);

  useImperativeHandle(patchesRef, () => ({
    capture(entryId) {
      const mesh = patchMeshes.current[entryId];
      const patch = patches[EXPERIENCE_ENTRIES.findIndex((entry) => entry.id === entryId)];
      if (!detailInteractiveEnabled || !mesh || !patch) return null;

      const getAnchor = () => projectExperiencePatch(mesh, camera, gl.domElement);
      const initialAnchor = getAnchor();
      setHoveredPatchId(null);
      setInteractiveCursor(false);
      return {
        artwork: patch.artwork,
        initialAnchor,
        getAnchor,
        setLifted(lifted) { mesh.visible = !lifted; },
      };
    },
  }), [camera, detailInteractiveEnabled, gl, patches]);

  const bonfireModel = useMemo(() => {
    const bonfireScene = bonfireGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(bonfireScene);
    bonfireScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    bonfireScene.updateMatrixWorld(true);
    const bonfireBounds = new THREE.Box3().setFromObject(bonfireScene);
    const bonfireCenter = bonfireBounds.getCenter(new THREE.Vector3());
    bonfireScene.position.x -= bonfireCenter.x;
    bonfireScene.position.z -= bonfireCenter.z;
    bonfireScene.position.y -= bonfireBounds.min.y;
    return bonfireScene;
  }, [bonfireGltf.scene]);

  const treeStumpModel = useMemo(() => {
    const stumpScene = treeStumpGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(stumpScene);
    stumpScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    stumpScene.updateMatrixWorld(true);
    const stumpBounds = new THREE.Box3().setFromObject(stumpScene);
    const stumpCenter = stumpBounds.getCenter(new THREE.Vector3());
    stumpScene.position.x -= stumpCenter.x;
    stumpScene.position.z -= stumpCenter.z;
    stumpScene.position.y -= stumpBounds.min.y;
    return stumpScene;
  }, [treeStumpGltf.scene]);

  const stumpPositions = useMemo<[number, number, number][]>(
    () => [
      [0.2, 1.12, 4.5],
      [0.6, 1.12, 3.7],
      [1.45, 1.12, 3.1],
      [2.1, 1.12, 3.95],
      [2.35, 1.12, 4.85],
    ],
    []
  );
  const logoRotationOffsets = useMemo<number[]>(
    () => [0.45, 0, -.4, -0.8, -1.25],
    []
  );

  const isExperienceHovered =
    hovered && (interactiveEnabled || detailInteractiveEnabled);

  useEffect(() => {
    if (hovered) return;
    setHoveredPatchId(null);
  }, [hovered]);

  useEffect(() => {
    updateModelHoverState(
      bonfireModel,
      isExperienceHovered,
      0.13,
      0.03,
      "#4a3f33",
      "#14100d"
    );
    updateModelHoverState(
      treeStumpModel,
      isExperienceHovered,
      0.09,
      0.02,
      "#40372d",
      "#110d0a"
    );
  }, [bonfireModel, isExperienceHovered, treeStumpModel]);

  const handleSectionPointerEnter = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (!(interactiveEnabled || detailInteractiveEnabled)) return;
    onHoverChange(true);
    setInteractiveCursor(true);
  };

  const handleSectionPointerLeave = (event: ThreeEvent<PointerEvent>) => {
    if (pointerRemainsOnTarget(event)) return;
    onHoverChange(false);
    setInteractiveCursor(false);
  };

  const handleSectionClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (interactiveEnabled && event.delta <= LANDMARK_CLICK_SLOP) onClick("tablets");
  };

  return (
    <group>
      <group
        position={[1.3, 1.25, 4.5]}
        rotation={[0., -0.12, 0]}
        scale={isExperienceHovered ? 2.08 : 2}
        onPointerEnter={handleSectionPointerEnter}
        onPointerMove={handleSectionPointerEnter}
        onPointerLeave={handleSectionPointerLeave}
        onClick={handleSectionClick}
      >
        <Clone object={bonfireModel} />
      </group>
      {stumpPositions.map((stumpPosition, index) => {
        const entry = EXPERIENCE_ENTRIES[index];
        const patch = patches[index];
        const stumpHovered = hoveredPatchId === entry?.id;
        const stumpRotation = -0.6 + index * 0.42;
        const handleStumpPointerEnter = (event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          if (interactiveEnabled || detailInteractiveEnabled) {
            setHoveredPatchId(entry?.id ?? null);
            onHoverChange(true);
            setInteractiveCursor(true);
          }
        };
        const handleStumpPointerLeave = (event: ThreeEvent<PointerEvent>) => {
          if (pointerRemainsOnTarget(event)) return;
          setHoveredPatchId((current) => (current === entry?.id ? null : current));
          onHoverChange(false);
          setInteractiveCursor(false);
        };
        const handleStumpClick = (event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (event.delta > LANDMARK_CLICK_SLOP) return;
          if (interactiveEnabled) onClick("tablets");
          if (detailInteractiveEnabled && entry) onDetailSelect(entry.id);
        };

        return (
          <group
            key={`stump-${index}`}
            position={stumpPosition}
            rotation={[0, stumpRotation, 0]}
            onPointerEnter={handleStumpPointerEnter}
            onPointerMove={handleStumpPointerEnter}
            onPointerLeave={handleStumpPointerLeave}
            onClick={handleStumpClick}
          >
            <group scale={0.12}>
              <Clone object={treeStumpModel} />
            </group>
            {entry && patch && (
              <>
                <group
                  position={[0, stumpHovered ? 0.55 : 0.54, 0]}
                  rotation={[0, logoRotationOffsets[index], 0]}
                >
                  <mesh
                    rotation={[-Math.PI / 2 + 0.42, 0, 0]}
                    visible={entry.id !== activeEntryId}
                    ref={(mesh) => { patchMeshes.current[entry.id] = mesh; }}
                  >
                    <planeGeometry args={[EXPERIENCE_PATCH_WIDTH, EXPERIENCE_PATCH_HEIGHT]} />
                    <meshBasicMaterial
                      map={patch.texture}
                      alphaTest={0.45}
                      side={THREE.DoubleSide}
                      toneMapped={false}
                    />
                  </mesh>
                  {showDetailControls && (
                    <SceneObjectButton
                      id={entry.id}
                      label={entry.company}
                      position={[0, 0, 0]}
                      enabled={detailInteractiveEnabled}
                      onActivate={() => onDetailSelect(entry.id)}
                      onRegister={onDetailControlRegister}
                    />
                  )}
                </group>
                <mesh
                  position={[0, 0.18, 0.08]}
                  rotation={[-Math.PI / 2.6, 0, 0]}
                  visible={stumpHovered || hovered}
                >
                  <ringGeometry args={[0.11, 0.135, 6]} />
                  <meshStandardMaterial
                    color={environmentPalette.tabletHover}
                    emissive={environmentPalette.tabletEmissiveHover}
                    emissiveIntensity={0.32}
                    transparent
                    opacity={0.8}
                  />
                </mesh>
              </>
            )}
            <mesh
              position={[0, 0.07, 0]}
              castShadow
              receiveShadow
            >
              <cylinderGeometry args={[0.12, 0.18, 0.14, 6]} />
              <meshStandardMaterial
                color={environmentPalette.tabletBase}
                flatShading
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

useGLTF.preload("/models/Pine.glb");
useGLTF.preload("/models/Mountain.glb");
useGLTF.preload("/models/Bonfire.glb");
useGLTF.preload("/models/Tree stump.glb");

function MountainRopeBridge() {
  const geometry = useMemo(createBridgeGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.92} />
    </mesh>
  );
}

function MountainBackdrop() {
  const { scene } = useGLTF("/models/Mountain.glb");
  const geometry = useMemo(() => createMountainGeometry(scene), [scene]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} position={SCENE_ANCHORS.mountain} rotation={[0, 0.16, 0]} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.94} />
    </mesh>
  );
}

const CLOUD_LAYOUT = [
  { position: [-5.7, 7.95, -22], scale: [0.82, 0.38, 0.73], phase: 0, drift: 0.66 },
  { position: [7, 8.7, -21], scale: [1.18, 0.52, 0.89], phase: 2.2, drift: 0.9 },
  { position: [18.7, 6.83, -26], scale: [1.48, 0.55, 0.96], phase: 4.5, drift: 1.22 },
  { position: [36.2, 11.48, -32], scale: [0.96, 0.35, 0.67], phase: 5.8, drift: 0.88 },
] satisfies { position: [number, number, number]; scale: [number, number, number]; phase: number; drift: number }[];

function Clouds({ reducedMotion }: { reducedMotion: boolean }) {
  const cloudGroupRef = useRef<Group>(null);

  useFrame(({ clock }) => {
    const group = cloudGroupRef.current;
    if (!group || reducedMotion) return;
    const elapsed = clock.getElapsedTime() * 0.06;
    group.children.forEach((cloud, index) => {
      const { position: [x, y, z], phase, drift } = CLOUD_LAYOUT[index];
      const t = elapsed + phase;
      cloud.position.set(
        x + Math.sin(t) * drift,
        y + Math.sin(t * 1.45) * 0.14,
        z + Math.cos(t * 0.7) * 0.38,
      );
    });
  });

  return (
    <group ref={cloudGroupRef}>
      {CLOUD_LAYOUT.map(({ phase, position, scale }) => (
        <group
          key={phase}
          position={position}
          scale={scale}
        >
          <mesh position={[0, 0, 0]}>
            <dodecahedronGeometry args={[1.06, 0]} />
            <meshStandardMaterial
              color={environmentPalette.cloudMain}
              flatShading
              transparent
              opacity={0.88}
            />
          </mesh>
          <mesh position={[-1.18, 0.12, 0.12]}>
            <dodecahedronGeometry args={[0.75, 0]} />
            <meshStandardMaterial
              color={environmentPalette.cloudBright}
              flatShading
              transparent
              opacity={0.9}
            />
          </mesh>
          <mesh position={[1.12, 0.1, 0.04]}>
            <dodecahedronGeometry args={[0.83, 0]} />
            <meshStandardMaterial
              color={environmentPalette.cloudCool}
              flatShading
              transparent
              opacity={0.86}
            />
          </mesh>
          <mesh position={[0.22, 0.3, 0.12]} scale={[0.88, 0.78, 0.9]}>
            <dodecahedronGeometry args={[0.63, 0]} />
            <meshStandardMaterial
              color={environmentPalette.cloudCore}
              flatShading
              transparent
              opacity={0.9}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ExperienceEngraving({ hovered }: { hovered: boolean }) {
  const baseScale = hovered ? 0.55 : 0.5;

  return (
    <group
      position={[1.15, 1.37, 5.5]}
      rotation={[0, -0.16, 0]}
      scale={baseScale}
    >
      <mesh position={[0, -0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.3, 0.26, 0.12]} />
        <meshStandardMaterial color={VISUAL_TOKENS.typography.signFace} roughness={0.94} flatShading />
      </mesh>
      <LandmarkTitle position={[0, -0.13, 0.07]} size={[1.22, 0.23]} fontSize={0.218}>
        Experience
      </LandmarkTitle>
    </group>
  );
}

type TrailheadChasing50SignProps = {
  interactiveEnabled: boolean;
  hovered: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: (target: InteractiveTarget) => void;
  signRef: RefObject<Group | null>;
};

function TrailheadChasing50Sign({
  interactiveEnabled,
  hovered,
  onHoverChange,
  onClick,
  signRef,
}: TrailheadChasing50SignProps) {
  const geometry = useMemo(createTrailSignGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const signScale = hovered ? 1.15 : 1.12;

  return (
    <group
      ref={signRef}
      position={[-0.9, 1.2, -5.5]}
      rotation={[0, -0.04, 0]}
      scale={signScale}
      onPointerMove={interactiveEnabled ? (event) => {
        const aboveGround = isAboveIslandGround(event.point.y);
        if (aboveGround) event.stopPropagation();
        onHoverChange(aboveGround);
        setInteractiveCursor(aboveGround);
      } : undefined}
      onPointerLeave={interactiveEnabled ? (event) => {
        if (pointerRemainsOnTarget(event)) return;
        onHoverChange(false);
        setInteractiveCursor(false);
      } : undefined}
      onClick={interactiveEnabled ? (event) => {
        if (!isAboveIslandGround(event.point.y)) return;
        event.stopPropagation();
        if (event.delta <= LANDMARK_CLICK_SLOP) onClick("chasing50");
      } : undefined}
    >
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </mesh>
      <LandmarkTitle position={[0, TRAIL_SIGN_HEIGHT, TRAIL_SIGN_FACE_Z + 0.001]} size={[1.045, 0.29]} fontSize={0.216} painted>
        Chasing 50
      </LandmarkTitle>
    </group>
  );
}

function useForestFloorTexture() {
  const gl = useThree((state) => state.gl);
  const texture = useTexture("/textures-optimized/forest-floor.webp");
  useEffect(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(3.4, 3.4);
    texture.anisotropy = gl.capabilities.getMaxAnisotropy();
    texture.needsUpdate = true;
  }, [gl, texture]);
  return texture;
}

function GrassGround({
  geometryDetail, pines, texture
}: { geometryDetail: number; pines: PinePlacement[]; texture: THREE.Texture }) {
  const geometry = useMemo(() => createForestFloor(geometryDetail, pines), [geometryDetail, pines]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh
      geometry={geometry}
      position={[0, 1, FOREST_FLOOR_CENTER_Z]}
      rotation={[0, -Math.PI / 2, 0]}
      scale={2}
      receiveShadow
    >
      <meshStandardMaterial
        map={texture}
        vertexColors
        roughness={1}
        metalness={0}
      />
    </mesh>
  );
}

function IslandShorelineRim({ geometryDetail, texture }: { geometryDetail: number; texture: THREE.Texture }) {
  const shorelineGeometry = useMemo(() => createIslandBank(geometryDetail), [geometryDetail]);
  useEffect(() => () => shorelineGeometry.dispose(), [shorelineGeometry]);

  return (
    <mesh geometry={shorelineGeometry} receiveShadow>
      <meshStandardMaterial
        map={texture}
        vertexColors
        roughness={1}
        metalness={0}
      />
    </mesh>
  );
}

type LowPolyEnvironmentProps = {
  mapVisible: boolean;
  mapInteractiveEnabled: boolean;
  onStateSelect: (stateId: string, trigger: SVGPathElement) => void;
  tabletsInteractiveEnabled: boolean;
  tabletsDetailInteractiveEnabled: boolean;
  showExperienceControls: boolean;
  tabletsHovered: boolean;
  onTabletsHoverChange: (hovered: boolean) => void;
  onTabletsClick: (target: InteractiveTarget) => void;
  onTabletDetailSelect: (entryId: string) => void;
  onExperienceControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  activeExperienceId: string | null;
  experiencePatchesRef: RefObject<ExperiencePatchesHandle | null>;
  tabletsRef: RefObject<Group | null>;
  chasing50SignRef: RefObject<Group | null>;
  chasing50InteractiveEnabled: boolean;
  chasing50Hovered: boolean;
  onChasing50HoverChange: (hovered: boolean) => void;
  onChasing50Click: (target: InteractiveTarget) => void;
  reducedMotion: boolean;
  qualityTier: SceneQualityTier;
};

export function LowPolyEnvironment({
  mapVisible,
  mapInteractiveEnabled,
  onStateSelect,
  tabletsInteractiveEnabled,
  tabletsDetailInteractiveEnabled,
  showExperienceControls,
  tabletsHovered,
  onTabletsHoverChange,
  onTabletsClick,
  onTabletDetailSelect,
  onExperienceControlRegister,
  activeExperienceId,
  experiencePatchesRef,
  tabletsRef,
  chasing50SignRef,
  chasing50InteractiveEnabled,
  chasing50Hovered,
  onChasing50HoverChange,
  onChasing50Click,
  reducedMotion,
  qualityTier,
}: LowPolyEnvironmentProps) {
  const quality = SCENE_QUALITY_PRESETS[qualityTier];
  const pines = quality.decorativeEffects ? FOREST_PINES : CLEARING_PINES;
  const forestFloorTexture = useForestFloorTexture();
  const handleExperienceSectionHover = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      if (!(tabletsInteractiveEnabled || tabletsDetailInteractiveEnabled)) return;
      onTabletsHoverChange(true);
      setInteractiveCursor(true);
    },
    [
      onTabletsHoverChange,
      tabletsDetailInteractiveEnabled,
      tabletsInteractiveEnabled,
    ]
  );

  const handleExperienceSectionLeave = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (pointerRemainsOnTarget(event)) return;
      onTabletsHoverChange(false);
      setInteractiveCursor(false);
    },
    [onTabletsHoverChange]
  );

  const handleExperienceSectionClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      if (tabletsInteractiveEnabled && event.delta <= LANDMARK_CLICK_SLOP) onTabletsClick("tablets");
    },
    [onTabletsClick, tabletsInteractiveEnabled]
  );

  return (
    <group>
      <LakeSurface reducedMotion={reducedMotion} />

      <mesh
        position={[0, 0, 3.2]}
        rotation={[0, -Math.PI / 2, 0]}
        receiveShadow
      >
        <cylinderGeometry
          args={[8.2, 9.4, 2.2, Math.round(96 * quality.geometryDetail), 1, false, Math.PI, Math.PI]}
        />
        <meshStandardMaterial color={PALETTE.islandSide} flatShading />
      </mesh>

      <IslandShorelineRim geometryDetail={quality.geometryDetail} texture={forestFloorTexture} />
      <GrassGround geometryDetail={quality.geometryDetail} pines={pines} texture={forestFloorTexture} />

      <MountainRopeBridge />

      <group
        onPointerEnter={handleExperienceSectionHover}
        onPointerMove={handleExperienceSectionHover}
        onPointerLeave={handleExperienceSectionLeave}
        onClick={handleExperienceSectionClick}
      >
        <ExperienceEngraving
          hovered={tabletsHovered && tabletsInteractiveEnabled}
        />
      </group>
      <TrailheadChasing50Sign
        signRef={chasing50SignRef}
        interactiveEnabled={chasing50InteractiveEnabled}
        hovered={chasing50Hovered}
        onHoverChange={onChasing50HoverChange}
        onClick={onChasing50Click}
      />

      {pines.map(({ position, scale }) => (
        <Tree key={position.join(",")} position={position} scale={scale} shadows={quality.shadows} />
      ))}

      <mesh position={[2.75, 1.27, -1.65]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color={PALETTE.rock} flatShading />
      </mesh>

      <group ref={tabletsRef}>
        <CampfireExperience
          interactiveEnabled={tabletsInteractiveEnabled}
          detailInteractiveEnabled={tabletsDetailInteractiveEnabled}
          showDetailControls={showExperienceControls}
          hovered={tabletsHovered}
          onHoverChange={onTabletsHoverChange}
          onClick={onTabletsClick}
          onDetailSelect={onTabletDetailSelect}
          onDetailControlRegister={onExperienceControlRegister}
          activeEntryId={activeExperienceId}
          patchesRef={experiencePatchesRef}
        />
      </group>
      {quality.decorativeEffects && <Clouds reducedMotion={reducedMotion} />}
      <MountainBackdrop />
      {mapVisible && (
        <UnitedStatesMap
          interactive={mapInteractiveEnabled}
          onStateSelect={onStateSelect}
          onMapPointerMove={() => setInteractiveCursor(false)}
        />
      )}
    </group>
  );
}
