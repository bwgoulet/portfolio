"use client";

import {
  PALETTE,
  SCENE_ANCHORS,
  SCENE_QUALITY_PRESETS,
  type SceneQualityTier,
} from "@/config/sceneConfig";
import { VISUAL_TOKENS } from "@/config/visualTokens";
import { Clone, useGLTF, useTexture } from "@react-three/drei";
import type { RefObject } from "react";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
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

const PROJECT_DISPLAY_POSITION: THREE.Vector3Tuple = [0.2, 1.245, 3.38];
const PROJECT_DISPLAY_YAW = -0.6;
const PROJECT_PLAQUES = [
  { id: "fast-wallet", position: [-1.08, 0, -0.61], mountHeight: 0.19 },
  { id: "brevity", position: [-0.11, 0, -0.61], mountHeight: 0.19 },
  { id: "unc-smash", position: [0.86, 0, -0.61], mountHeight: 0.19 },
  { id: "poker-tracker", position: [-0.90, 0, 0.44], mountHeight: 0.11 },
  { id: "portfolio", position: [0.07, 0, 0.44], mountHeight: 0.11 },
  { id: "cloudify", position: [1.04, 0, 0.44], mountHeight: 0.11 },
] satisfies { id: string; position: THREE.Vector3Tuple; mountHeight: number }[];

const PLAQUE_PITCH = -0.545;
const PLAQUE_DEPTH = 0.052;

export type ProjectPlaquesHandle = {
  capture: (projectId: string, fromTimeline?: boolean) => ProjectPlaqueOrigin | null;
};

type CampfireProjectsProps = {
  interactiveEnabled: boolean;
  projectsInteractive: boolean;
  showProjectControls: boolean;
  hovered: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
  onProjectClick: (projectId: string) => void;
  onProjectControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  plaquesHandleRef: RefObject<ProjectPlaquesHandle | null>;
};

function CampfireProjects({
  interactiveEnabled,
  projectsInteractive,
  showProjectControls,
  hovered,
  onHoverChange,
  onClick,
  onProjectClick,
  onProjectControlRegister,
  plaquesHandleRef,
}: CampfireProjectsProps) {
  const [hoveredProjectId, setHoveredProjectId] = useState<string | null>(null);
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const interactionLocked = useRef(!projectsInteractive);
  const waitForPointerMove = useRef(false);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const pointerSelectedId = useRef<string | null>(null);
  const plaqueGroups = useRef<Record<string, Group | null>>({});
  const plaqueFaces = useRef<Record<string, THREE.Mesh | null>>({});
  const bonfireGltf = useGLTF("/models/Bonfire.glb");
  const images = useTexture(PROJECT_PLAQUES.map(({ id }) => PROJECT_NOTE_RECORD[id].imageSrc));
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const plaques = useMemo(() => images.map((image, index) => {
    const project = PROJECT_NOTE_RECORD[PROJECT_PLAQUES[index].id];
    const plaque = createProjectPlaque(image.image as HTMLImageElement, project.title);
    plaque.texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return plaque;
  }), [gl, images]);
  useEffect(() => () => plaques.forEach(({ texture }) => texture.dispose()), [plaques]);

  useLayoutEffect(() => {
    interactionLocked.current = !projectsInteractive;
    if (projectsInteractive) return;
    setHoveredProjectId(null);
    setFocusedProjectId(null);
  }, [projectsInteractive]);

  useEffect(() => {
    const handlePointerMove = ({ clientX: x, clientY: y }: PointerEvent) => {
      const previous = lastPointer.current;
      lastPointer.current = { x, y };
      if (!interactionLocked.current && (previous?.x !== x || previous?.y !== y)) {
        waitForPointerMove.current = false;
      }
    };
    window.addEventListener("pointermove", handlePointerMove, true);
    return () => window.removeEventListener("pointermove", handlePointerMove, true);
  }, []);

  useImperativeHandle(plaquesHandleRef, () => ({
    capture(projectId, fromTimeline = false) {
      const group = plaqueGroups.current[projectId];
      const face = plaqueFaces.current[projectId];
      const plaque = plaques[PROJECT_PLAQUES.findIndex(({ id }) => id === projectId)];
      if ((interactionLocked.current && !fromTimeline) || !group || !face || !plaque) return null;

      const getAnchor = () => projectLandmarkPlane(face, camera, gl.domElement, ...PROJECT_PLAQUE_SIZE);
      interactionLocked.current = true;
      // Resume hover only after a new native movement, even if R3F reuses an old event.
      waitForPointerMove.current = true;
      if (fromTimeline) pointerSelectedId.current = null;
      setHoveredProjectId(null);
      setFocusedProjectId(null);
      setInteractiveCursor(false);
      return {
        artwork: plaque.artwork,
        initialAnchor: getAnchor(),
        getAnchor,
        setLifted(lifted) { group.visible = !lifted; },
      };
    },
  }), [camera, gl, plaques]);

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

  useEffect(() => {
    updateModelHoverState(bonfireModel, hovered, 0.13, 0.03, "#4a3f33", "#14100d");
  }, [bonfireModel, hovered]);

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
      <group
        position={SCENE_ANCHORS.campfire}
        rotation={[0, -0.12, 0]}
        scale={hovered ? 2.08 : 2}
      >
        <Clone object={bonfireModel} />
      </group>
      <group position={PROJECT_DISPLAY_POSITION} rotation={[0, PROJECT_DISPLAY_YAW, 0]}>
        <ProjectsEngraving hovered={hovered && interactiveEnabled} />
        {PROJECT_PLAQUES.map(({ id, position, mountHeight }, index) => {
          const project = PROJECT_NOTE_RECORD[id];
          const plaqueHovered = projectsInteractive && hoveredProjectId === id;
          const plaqueFocused = projectsInteractive && focusedProjectId === id;
          const [width, height] = PROJECT_PLAQUE_SIZE;

          const handlePlaquePointerMove = (event: ThreeEvent<PointerEvent>) => {
            event.stopPropagation();
            if (interactionLocked.current || waitForPointerMove.current) return;
            setHoveredProjectId(id);
            setInteractiveCursor(true);
          };

          const handlePlaquePointerLeave = (event: ThreeEvent<PointerEvent>) => {
            if (pointerRemainsOnTarget(event)) return;
            setHoveredProjectId((current) => current === id ? null : current);
            setInteractiveCursor(false);
          };

          const handlePlaqueClick = (event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation();
            if (interactionLocked.current || event.delta > LANDMARK_CLICK_SLOP) return;
            lastPointer.current = { x: event.clientX, y: event.clientY };
            pointerSelectedId.current = id;
            onProjectClick(id);
          };

          const handleProjectFocus = (focusVisible: boolean, hasFocus: boolean) => {
            const isPointerReturn = hasFocus && pointerSelectedId.current === id;
            if (hasFocus) pointerSelectedId.current = null;
            if (focusVisible && !isPointerReturn) {
              setFocusedProjectId(id);
            } else {
              setFocusedProjectId((current) => current === id ? null : current);
            }
          };

          return (
            <group
              key={id}
              position={position}
              onPointerMove={projectsInteractive ? handlePlaquePointerMove : undefined}
              onPointerLeave={projectsInteractive ? handlePlaquePointerLeave : undefined}
              onClick={projectsInteractive ? handlePlaqueClick : undefined}
            >
              <mesh position={[0, mountHeight / 2, -0.03]} castShadow receiveShadow>
                <boxGeometry args={[0.74, mountHeight, 0.44]} />
                <meshStandardMaterial color="#79563d" roughness={0.94} />
              </mesh>
              <group
                ref={(group) => { plaqueGroups.current[id] = group; }}
                position={[0, mountHeight + 0.014, 0.06]}
                rotation={[PLAQUE_PITCH, 0, 0]}
              >
                <mesh position={[0, height / 2, 0]} castShadow>
                  <boxGeometry args={[width, height, PLAQUE_DEPTH]} />
                  <meshStandardMaterial color="#8b6345" roughness={0.92} />
                </mesh>
                {plaqueFocused && (
                  <mesh position={[0, height / 2, PLAQUE_DEPTH / 2 + 0.001]}>
                    <planeGeometry args={[width + 0.024, height + 0.024]} />
                    <meshBasicMaterial color="#ffe9b3" toneMapped={false} />
                  </mesh>
                )}
                <mesh
                  ref={(face) => { plaqueFaces.current[id] = face; }}
                  position={[0, height / 2, PLAQUE_DEPTH / 2 + 0.002]}
                >
                  <planeGeometry args={PROJECT_PLAQUE_SIZE} />
                  <meshBasicMaterial
                    color={plaqueHovered ? "#ffffff" : "#f2eae0"}
                    map={plaques[index].texture}
                    toneMapped={false}
                  />
                </mesh>
                {showProjectControls && (
                  <SceneObjectButton
                    id={id}
                    label={project.title}
                    position={[0, height / 2, PLAQUE_DEPTH / 2]}
                    enabled={projectsInteractive}
                    focusStyle="note"
                    showFocus={false}
                    onActivate={() => {
                      if (interactionLocked.current) return;
                      pointerSelectedId.current = null;
                      onProjectClick(id);
                    }}
                    onRegister={onProjectControlRegister}
                    onFocusChange={handleProjectFocus}
                  />
                )}
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}

useGLTF.preload("/models/Pine.glb");
useGLTF.preload("/models/Mountain.glb");
useGLTF.preload("/models/Bonfire.glb");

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
      position={[0.08, 0.18, 0.89]}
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
