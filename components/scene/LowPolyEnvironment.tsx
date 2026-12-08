"use client";

import {
  CAMERA_PRESETS,
  PALETTE,
  SCENE_ANCHORS,
  SCENE_QUALITY_PRESETS,
  type SceneQualityTier,
} from "@/config/sceneConfig";
import { VISUAL_TOKENS } from "@/config/visualTokens";
import { Clone, useGLTF, useTexture } from "@react-three/drei";
import type { RefObject } from "react";
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import type { Group } from "three";
import { SceneObjectButton } from "./SceneObjectButton";
import { projectLandmarkPlane } from "./landmarkProjection";
import { PROJECT_NOTE_RECORD } from "./projectNotes";
import { createProjectPlaque, PROJECT_PLAQUE_SIZE, type ProjectPlaqueOrigin } from "./projectPlaque";
import {
  CLEARING_PINES,
  FOREST_FLOOR_CENTER_Z,
  FOREST_PINES,
  createForestFloor,
  createIslandBank,
  type PinePlacement,
} from "./forestFloor";
import { createIslandGreenery } from "./islandDetails";
import { LakeSurface } from "./LakeSurface";
import { LandmarkTitle } from "./LandmarkTitle";
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from "./landmarkPointer";
import { createMountainGeometry } from "./mountainGeometry";
import { createBridgeGeometry } from "./trailGeometry";
import { UnitedStatesMap } from "./UnitedStatesMap";
import { Chasing50Trailhead, type Chasing50TrailheadProps } from "./Chasing50Trailhead";

const environmentPalette = VISUAL_TOKENS.scene.environment;
const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? "pointer" : "auto";
};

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

const PROJECT_STUMPS = [
  { id: "poker-tracker", position: [0.36, 1.12, 4.97], yaw: 0.14 },
  { id: "portfolio", position: [2.18, 1.12, 5.23], yaw: -0.3 },
  { id: "cloudify", position: [0.09, 1.12, 3.94], yaw: 0.08 },
  { id: "unc-smash", position: [2.46, 1.12, 4.23], yaw: -0.34 },
  { id: "fast-wallet", position: [0.69, 1.12, 3.13], yaw: -0.02 },
  { id: "brevity", position: [1.85, 1.12, 3.36], yaw: -0.18 },
] satisfies { id: string; position: THREE.Vector3Tuple; yaw: number }[];

const PLAQUE_REST_PITCH = -0.83;
const PLAQUE_DEPTH = 0.052;
const STUMP_TOP = 0.475;

export type ProjectStumpsHandle = {
  capture: (projectId: string) => ProjectPlaqueOrigin | null;
};

type CampfireProjectsProps = {
  interactiveEnabled: boolean;
  projectsInteractive: boolean;
  showProjectControls: boolean;
  hovered: boolean;
  reducedMotion: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
  onProjectClick: (projectId: string) => void;
  onProjectControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  stumpsHandleRef: RefObject<ProjectStumpsHandle | null>;
};

function CampfireProjects({
  interactiveEnabled,
  projectsInteractive,
  showProjectControls,
  hovered,
  reducedMotion,
  onHoverChange,
  onClick,
  onProjectClick,
  onProjectControlRegister,
  stumpsHandleRef,
}: CampfireProjectsProps) {
  const [hoveredProjectId, setHoveredProjectId] = useState<string | null>(null);
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const activeProjectId = projectsInteractive ? hoveredProjectId ?? focusedProjectId : null;
  const plaquePivots = useRef<Record<string, Group | null>>({});
  const plaqueFaces = useRef<Record<string, THREE.Mesh | null>>({});
  const bonfireGltf = useGLTF("/models/Bonfire.glb");
  const treeStumpGltf = useGLTF("/models/Tree stump.glb");
  const images = useTexture(PROJECT_STUMPS.map(({ id }) => PROJECT_NOTE_RECORD[id].imageSrc));
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const plaques = useMemo(() => images.map((image, index) => {
    const project = PROJECT_NOTE_RECORD[PROJECT_STUMPS[index].id];
    const plaque = createProjectPlaque(image.image as HTMLImageElement, project.title);
    plaque.texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return plaque;
  }), [gl, images]);
  useEffect(() => () => plaques.forEach(({ texture }) => texture.dispose()), [plaques]);

  useEffect(() => {
    if (projectsInteractive) return;
    setHoveredProjectId(null);
    setFocusedProjectId(null);
  }, [projectsInteractive]);

  useFrame((_, delta) => {
    for (const { id } of PROJECT_STUMPS) {
      const pivot = plaquePivots.current[id];
      if (!pivot) continue;
      const isTipped = !reducedMotion && pivot.visible && activeProjectId === id;
      const pitch = isTipped ? PLAQUE_REST_PITCH + 0.16 : PLAQUE_REST_PITCH;
      if (pivot.rotation.x === pitch) continue;
      pivot.rotation.x = reducedMotion || Math.abs(pivot.rotation.x - pitch) < 0.001
        ? pitch
        : THREE.MathUtils.damp(pivot.rotation.x, pitch, 20, delta);
    }
  });

  useImperativeHandle(stumpsHandleRef, () => ({
    capture(projectId) {
      const pivot = plaquePivots.current[projectId];
      const face = plaqueFaces.current[projectId];
      const plaque = plaques[PROJECT_STUMPS.findIndex(({ id }) => id === projectId)];
      if (!projectsInteractive || !pivot || !face || !plaque) return null;

      const getAnchor = () => projectLandmarkPlane(face, camera, gl.domElement, ...PROJECT_PLAQUE_SIZE);
      const initialAnchor = getAnchor();
      setHoveredProjectId(null);
      setFocusedProjectId(null);
      setInteractiveCursor(false);
      return {
        artwork: plaque.artwork,
        initialAnchor,
        getAnchor,
        setLifted(lifted) {
          // The sheet starts from the tipped face and returns to the resting one.
          pivot.rotation.x = PLAQUE_REST_PITCH;
          pivot.visible = !lifted;
        },
      };
    },
  }), [camera, gl, plaques, projectsInteractive]);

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

  useEffect(() => {
    updateModelHoverState(bonfireModel, hovered, 0.13, 0.03, "#4a3f33", "#14100d");
    updateModelHoverState(treeStumpModel, hovered, 0.09, 0.02, "#40372d", "#110d0a");
  }, [bonfireModel, hovered, treeStumpModel]);

  const handlePointerEnter = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHoverChange(true);
    setInteractiveCursor(true);
  };

  const handlePointerLeave = (event: ThreeEvent<PointerEvent>) => {
    if (pointerRemainsOnTarget(event)) return;
    onHoverChange(false);
    setInteractiveCursor(false);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (interactiveEnabled && event.delta <= LANDMARK_CLICK_SLOP) onClick();
  };

  return (
    <group
      onPointerEnter={interactiveEnabled ? handlePointerEnter : undefined}
      onPointerMove={interactiveEnabled ? handlePointerEnter : undefined}
      onPointerLeave={interactiveEnabled ? handlePointerLeave : undefined}
      onClick={interactiveEnabled || showProjectControls ? handleClick : undefined}
    >
      <ProjectsEngraving hovered={hovered && interactiveEnabled} />
      <group
        position={[1.3, 1.25, 4.5]}
        rotation={[0, -0.12, 0]}
        scale={hovered ? 2.08 : 2}
      >
        <Clone object={bonfireModel} />
      </group>
      {PROJECT_STUMPS.map(({ id, position, yaw }, index) => {
        const project = PROJECT_NOTE_RECORD[id];
        const plaqueActive = activeProjectId === id;
        const [cameraX, , cameraZ] = CAMERA_PRESETS.campfire.position;
        const plaqueYaw = Math.atan2(cameraX - position[0], cameraZ - position[2]) - yaw;
        const [plaqueWidth, plaqueHeight] = PROJECT_PLAQUE_SIZE;
        const handleStumpPointerMove = (event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          setHoveredProjectId(id);
          setInteractiveCursor(true);
        };
        const handleStumpPointerLeave = (event: ThreeEvent<PointerEvent>) => {
          if (pointerRemainsOnTarget(event)) return;
          setHoveredProjectId((current) => current === id ? null : current);
          setInteractiveCursor(false);
        };
        const handleStumpClick = (event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (event.delta <= LANDMARK_CLICK_SLOP) onProjectClick(id);
        };
        const handleProjectFocus = (focused: boolean) => {
          if (focused) {
            setHoveredProjectId(null);
            setFocusedProjectId(id);
          } else {
            setFocusedProjectId((current) => current === id ? null : current);
          }
        };

        return (
          <group
            key={id}
            position={position}
            rotation={[0, yaw, 0]}
            onPointerEnter={projectsInteractive ? handleStumpPointerMove : undefined}
            onPointerMove={projectsInteractive ? handleStumpPointerMove : undefined}
            onPointerLeave={projectsInteractive ? handleStumpPointerLeave : undefined}
            onClick={projectsInteractive ? handleStumpClick : undefined}
          >
            <group scale={0.12}>
              <Clone object={treeStumpModel} />
            </group>
            <group position={[0, STUMP_TOP, 0]} rotation={[0, plaqueYaw, 0]}>
              <mesh position={[0, 0.012, -0.05]} castShadow receiveShadow>
                <boxGeometry args={[0.54, 0.034, 0.22]} />
                <meshStandardMaterial color="#775239" roughness={0.9} />
              </mesh>
              <group
                ref={(pivot) => { plaquePivots.current[id] = pivot; }}
                position={[0, 0.039, 0]}
                rotation={[PLAQUE_REST_PITCH, 0, 0]}
              >
                <mesh position={[0, plaqueHeight / 2, 0]} castShadow>
                  <boxGeometry args={[plaqueWidth, plaqueHeight, PLAQUE_DEPTH]} />
                  <meshStandardMaterial color="#8b5b39" roughness={0.92} />
                </mesh>
                <mesh
                  ref={(face) => { plaqueFaces.current[id] = face; }}
                  position={[0, plaqueHeight / 2, PLAQUE_DEPTH / 2 + 0.001]}
                >
                  <planeGeometry args={PROJECT_PLAQUE_SIZE} />
                  <meshBasicMaterial
                    color={plaqueActive ? "#ffffff" : "#f4eadc"}
                    map={plaques[index].texture}
                    toneMapped={false}
                  />
                </mesh>
              </group>
              {showProjectControls && (
                <SceneObjectButton
                  id={id}
                  label={project.title}
                  position={[-0.25, 0.145, -0.08]}
                  enabled={projectsInteractive}
                  focusStyle="note"
                  onActivate={() => onProjectClick(id)}
                  onRegister={onProjectControlRegister}
                  onFocusChange={handleProjectFocus}
                />
              )}
            </group>
            <mesh
              position={[0, 0.18, 0.08]}
              rotation={[-Math.PI / 2.6, 0, 0]}
              visible={plaqueActive || hovered}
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
            <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.12, 0.18, 0.14, 6]} />
              <meshStandardMaterial color={environmentPalette.tabletBase} flatShading />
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

function IslandDetails() {
  const greenery = useMemo(createIslandGreenery, []);
  useEffect(() => () => greenery.dispose(), [greenery]);

  return (
    <mesh geometry={greenery} receiveShadow>
      <meshStandardMaterial
        vertexColors
        flatShading
        roughness={0.96}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

const CLOUD_LAYOUT = [
  { position: [-5.7, 7.95, -22], scale: [0.82, 0.38, 0.73], phase: 0, drift: 0.66 },
  { position: [7, 8.7, -21], scale: [1.18, 0.52, 0.89], phase: 2.2, drift: 0.9 },
  { position: [18.7, 6.83, -26], scale: [1.48, 0.55, 0.96], phase: 4.5, drift: 1.22 },
  { position: [36.2, 11.48, -32], scale: [0.96, 0.35, 0.67], phase: 5.8, drift: 0.88 },
] satisfies { position: [number, number, number]; scale: [number, number, number]; phase: number; drift: number }[];

function Clouds({ active, reducedMotion }: { active: boolean; reducedMotion: boolean }) {
  const cloudGroupRef = useRef<Group>(null);

  useFrame(({ clock }) => {
    const group = cloudGroupRef.current;
    if (!group || !active || reducedMotion) return;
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

function ProjectsEngraving({ hovered }: { hovered: boolean }) {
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
        Projects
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
  active: boolean;
  mapVisible: boolean;
  mapInteractiveEnabled: boolean;
  mapRef: RefObject<HTMLElement | null>;
  onStateSelect: (stateId: string, trigger: SVGPathElement) => void;
  campfireProjects: CampfireProjectsProps;
  chasing50Trailhead: Chasing50TrailheadProps;
  reducedMotion: boolean;
  qualityTier: SceneQualityTier;
};

export function LowPolyEnvironment({
  active,
  mapVisible,
  mapInteractiveEnabled,
  mapRef,
  onStateSelect,
  campfireProjects,
  chasing50Trailhead,
  reducedMotion,
  qualityTier,
}: LowPolyEnvironmentProps) {
  const quality = SCENE_QUALITY_PRESETS[qualityTier];
  const pines = quality.decorativeEffects ? FOREST_PINES : CLEARING_PINES;
  const forestFloorTexture = useForestFloorTexture();

  return (
    <group>
      <LakeSurface active={active} reducedMotion={reducedMotion} />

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
      <IslandDetails />

      <MountainRopeBridge />

      <Chasing50Trailhead {...chasing50Trailhead} />

      {pines.map(({ position, scale }) => (
        <Tree key={position.join(",")} position={position} scale={scale} shadows={quality.shadows} />
      ))}

      <mesh position={[2.75, 1.27, -1.65]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color={PALETTE.rock} flatShading />
      </mesh>

      <CampfireProjects {...campfireProjects} />
      {quality.decorativeEffects && <Clouds active={active} reducedMotion={reducedMotion} />}
      <MountainBackdrop />
      <UnitedStatesMap
        visible={mapVisible}
        mapRef={mapRef}
        interactive={mapInteractiveEnabled}
        onStateSelect={onStateSelect}
        onMapPointerMove={() => setInteractiveCursor(false)}
      />
    </group>
  );
}
