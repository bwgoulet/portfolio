"use client";

import gsap from "gsap";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { SCENE_ANCHORS, SCENE_QUALITY_PRESETS, type SceneQualityTier } from "@/config/sceneConfig";
import { VISUAL_TOKENS } from "@/config/visualTokens";
import { animateValue } from "@/lib/animation";

import {
  CABIN_DISPLAY_GRIDS,
  CABIN_INTERIOR_MODEL_ASSETS,
  CABIN_INTERIOR_TEXTURE_ASSETS,
  DRAGON_GATE_ARTWORK,
  GALLERY_PHOTOS,
  type GalleryPhoto,
} from "./cabinAssets";
import {
  createGalleryGridGeometry,
  GALLERY_CRT_ID,
  GALLERY_CRT_SCREEN,
  GALLERY_CRT_THUMBNAIL,
  GALLERY_FRAME_INSERT,
  GALLERY_FRAME_SIZE,
  GALLERY_GRID_MAT,
  GALLERY_PRINT_INSET,
  type GalleryControllerPickup,
  type GalleryMediaOrigin,
} from "./galleryPresentation";
import { createControllerPickup } from "./galleryController";
import { createControllerMoldings } from "./galleryControllerMoldings";
import { CabinPokerCase } from "./CabinPokerCase";
import type { GalleryPokerPickup } from "./galleryPoker";
import { GalleryShelves } from "./GalleryShelves";
import { projectLandmarkPlane } from "./landmarkProjection";
import { SceneObjectButton } from "./SceneObjectButton";

const configureRepeatingTexture = (
  texture: THREE.Texture,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
) => {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = maxAnisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
};

const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? "pointer" : "auto";
};

const DISPLAY_GRID_TEXTURE_SOURCES = CABIN_DISPLAY_GRIDS.map(({ textureSrc }) => textureSrc);
const { frameSize: DRAGON_FRAME_SIZE, border: DRAGON_FRAME_BORDER } = DRAGON_GATE_ARTWORK.framedPrint;
const [DRAGON_FRAME_WIDTH, DRAGON_FRAME_HEIGHT] = DRAGON_FRAME_SIZE;
const DRAGON_FRAME_DEPTH = 0.018;
const DRAGON_PRINT_WIDTH = DRAGON_FRAME_WIDTH - 2 * DRAGON_FRAME_BORDER;
const DRAGON_PRINT_HEIGHT = DRAGON_FRAME_HEIGHT - 2 * DRAGON_FRAME_BORDER;
const DRAGON_WALNUT = "#654631";
const FLOOR_TOP = 0.13;
const DESK_X = -0.57;
const DESK_SCALE = 0.016;
const CRT_Z = -0.385;
const DESK_SHELF_DEPTH = 0.16;
const DESK_SHELF_THICKNESS = 0.032;
const CONTROLLER_STAND_X = -0.165;
const CONTROLLER_STAND_TOP = 0.035;
// The shell clears the rear support and the shelf edge at the full hover scale.
const CONTROLLER_SHELF_Z = 0.105;
const CONTROLLER_SHELF_ROTATION: [number, number, number, "YXZ"] = [Math.PI / 2, -0.25, 0, "YXZ"];

const TAPE_START_Z = -0.65;
const TAPE_INSERTED_Z = -0.115;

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

function ShelfBook({ size: [width, height, depth], color, position, yaw = 0 }: {
  size: [number, number, number];
  color: string;
  position: [number, number, number];
  yaw?: number;
}) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[width * 0.035, 0, depth / 2 + 0.0005]}>
        <planeGeometry args={[width * 0.81, height * 0.7]} />
        <meshStandardMaterial color="#d8c6a7" roughness={1} />
      </mesh>
    </group>
  );
}

type CabinInteriorProps = {
  visible: boolean;
  photosInteractive: boolean;
  onPhotoSelect: (photoId: string, origin: GalleryMediaOrigin | null, control: HTMLButtonElement | null) => void;
  onControllerSelect: (pickup: GalleryControllerPickup, control: HTMLButtonElement | null) => void;
  onPokerCaseSelect: (pickup: GalleryPokerPickup, control: HTMLButtonElement | null) => void;
  reducedMotion: boolean;
  qualityTier: SceneQualityTier;
};

/** Starts cabin-only network work without doing anything at module evaluation time. */
export function preloadCabinInteriorAssets() {
  CABIN_INTERIOR_MODEL_ASSETS.forEach((assetPath) => {
    useGLTF.preload(assetPath);
  });
  useTexture.preload([...CABIN_INTERIOR_TEXTURE_ASSETS]);
}

export function clearCabinInteriorAssets() {
  CABIN_INTERIOR_MODEL_ASSETS.forEach((assetPath) => {
    useGLTF.clear(assetPath);
  });
  CABIN_INTERIOR_TEXTURE_ASSETS.forEach((assetPath) => {
    useTexture.clear(assetPath);
  });
}

export const CabinInterior = memo(function CabinInterior({
  visible,
  photosInteractive,
  onPhotoSelect,
  onControllerSelect,
  onPokerCaseSelect,
  reducedMotion,
  qualityTier,
}: CabinInteriorProps) {
  const quality = SCENE_QUALITY_PRESETS[qualityTier];
  const { cabinInterior } = VISUAL_TOKENS.scene;
  const chairGltf = useGLTF("/models/Chair.glb");
  const tableGltf = useGLTF("/models/Table.glb");
  const crtGltf = useGLTF("/models/CRT.glb");
  const gameCubeControllerGltf = useGLTF("/models/Game Cube Controller.glb");
  const chairModel = useMemo(() => {
    const chairScene = chairGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(chairScene);
    chairScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = quality.shadows;
        child.receiveShadow = quality.shadows;
      }
    });
    return chairScene;
  }, [chairGltf.scene, quality.shadows]);
  const tableModel = useMemo(() => {
    const tableScene = tableGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(tableScene);
    tableScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = quality.shadows;
        child.receiveShadow = quality.shadows;
      }
    });
    tableScene.updateMatrixWorld(true);
    const tableBounds = new THREE.Box3().setFromObject(tableScene);
    const tableCenter = tableBounds.getCenter(new THREE.Vector3());
    tableScene.position.x -= tableCenter.x;
    tableScene.position.z -= tableCenter.z;
    tableScene.position.y -= tableBounds.min.y;
    return { scene: tableScene, height: tableBounds.max.y - tableBounds.min.y };
  }, [quality.shadows, tableGltf.scene]);
  const deskTop = FLOOR_TOP + tableModel.height * DESK_SCALE;
  const crtModel = useMemo(() => {
    const crtScene = crtGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(crtScene);
    crtScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = quality.shadows;
      }
    });
    crtScene.updateMatrixWorld(true);
    const crtBounds = new THREE.Box3().setFromObject(crtScene);
    const crtSize = crtBounds.getSize(new THREE.Vector3());
    const crtCenter = crtBounds.getCenter(new THREE.Vector3());
    crtScene.position.x -= crtCenter.x;
    crtScene.position.z -= crtCenter.z;
    crtScene.position.y -= crtBounds.min.y;
    return { scene: crtScene, size: crtSize };
  }, [crtGltf.scene, quality.shadows]);
  const gameCubeControllerModel = useMemo(() => {
    const controllerScene = gameCubeControllerGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(controllerScene);
    controllerScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = quality.shadows;
      }
    });
    controllerScene.rotation.x = -Math.PI / 2;
    controllerScene.updateMatrixWorld(true);
    const controllerBounds = new THREE.Box3().setFromObject(controllerScene);
    const controllerSize = controllerBounds.getSize(new THREE.Vector3());
    const controllerCenter = controllerBounds.getCenter(new THREE.Vector3());
    controllerScene.position.x -= controllerCenter.x;
    controllerScene.position.z -= controllerCenter.z;
    controllerScene.position.y -= controllerCenter.y;
    const button = controllerScene.getObjectsByProperty("isMesh", true).find((object): object is THREE.Mesh =>
      object instanceof THREE.Mesh && !Array.isArray(object.material) && object.material.name === "Verde.001",
    );
    const moldings = createControllerMoldings(controllerScene);
    return { scene: controllerScene, size: controllerSize, button, moldings };
  }, [gameCubeControllerGltf.scene, quality.shadows]);
  useEffect(() => () => gameCubeControllerModel.moldings.dispose(), [gameCubeControllerModel]);
  const crtScale = useMemo(() => {
    if (crtModel.size.y <= Number.EPSILON) return 1;
    const desiredMonitorHeight = 0.39;
    return desiredMonitorHeight / crtModel.size.y;
  }, [crtModel.size.y]);
  const gameCubeControllerScale = useMemo(() => {
    if (gameCubeControllerModel.size.x <= Number.EPSILON) return 1;
    const desiredControllerWidth = 0.18;
    return desiredControllerWidth / gameCubeControllerModel.size.x;
  }, [gameCubeControllerModel.size.x]);
  const controllerShelfY = CONTROLLER_STAND_TOP + gameCubeControllerModel.size.z * gameCubeControllerScale / 2;
  const controllerShelfPosition = useMemo<THREE.Vector3Tuple>(
    () => [CONTROLLER_STAND_X, controllerShelfY, CONTROLLER_SHELF_Z],
    [controllerShelfY],
  );
  const galleryTextureSources = useMemo(
    () => Array.from(new Set(GALLERY_PHOTOS.map((photo) => photo.textureSrc))),
    [],
  );
  const galleryTextures = useTexture(galleryTextureSources);
  const galleryTextureBySrc = useMemo(
    () =>
      galleryTextureSources.reduce<Record<string, THREE.Texture>>(
        (texturesBySrc, source, index) => {
          const texture = galleryTextures[index];
          if (texture) {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            texture.needsUpdate = true;
            texturesBySrc[source] = texture;
          }
          return texturesBySrc;
        },
        {},
      ),
    [galleryTextureSources, galleryTextures],
  );
  const displayGridTextures = useTexture(DISPLAY_GRID_TEXTURE_SOURCES);
  const displayGridGeometry = useMemo(() => CABIN_DISPLAY_GRIDS.map(({ id }) => createGalleryGridGeometry(id)), []);
  const dragonTexture = useTexture(DRAGON_GATE_ARTWORK.textureSrc);
  const crtThumbnailTexture = useTexture(GALLERY_CRT_THUMBNAIL);
  const photoRefs = useRef<Record<string, THREE.Group | null>>({});
  const surfaceRefs = useRef<Record<string, THREE.Mesh | null>>({});
  const galleryControls = useRef<Record<string, HTMLButtonElement | null>>({});
  const cabinInteriorRef = useRef<THREE.Group | null>(null);
  const dragonFrameRef = useRef<THREE.Group | null>(null);
  const crtRef = useRef<THREE.Group | null>(null);
  const tapeRef = useRef<THREE.Group | null>(null);
  const controllerRef = useRef<THREE.Group | null>(null);
  const controllerHovering = useRef(false);
  const controllerHoverTween = useRef<ReturnType<typeof animateValue> | null>(null);
  const hoveredPhotoIdRef = useRef<string | null>(null);
  const [woodFloorTexture, wallTexture, tableTexture] = useTexture([
    "/textures-optimized/wood_floor_worn_diff_4k.jpg",
    "/textures-optimized/stained_pine_diff_4k.jpg",
    "/textures-optimized/oak_veneer_01_diff_4k.jpg",
  ]);
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const maxAnisotropy = gl.capabilities.getMaxAnisotropy();

  useEffect(() => {
    const holder = controllerRef.current;
    return () => {
      if (controllerHoverTween.current) {
        controllerHoverTween.current.kill();
        controllerHoverTween.current = null;
        if (holder) {
          holder.position.y = controllerShelfY;
          holder.scale.setScalar(gameCubeControllerScale);
        }
      }
      if (controllerHovering.current) {
        controllerHovering.current = false;
        setInteractiveCursor(false);
      }
    };
  }, [controllerShelfY, gameCubeControllerScale, photosInteractive, reducedMotion]);

  useEffect(() => () => displayGridGeometry.forEach((geometry) => geometry.dispose()), [displayGridGeometry]);

  useMemo(() => {
    displayGridTextures.forEach((texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
    });
    dragonTexture.colorSpace = THREE.SRGBColorSpace;
    dragonTexture.anisotropy = maxAnisotropy;
    dragonTexture.needsUpdate = true;
    const screenAspect = GALLERY_CRT_SCREEN[0] / GALLERY_CRT_SCREEN[1];
    const image = crtThumbnailTexture.image as
      | { width: number; height: number }
      | undefined;
    const imageAspect =
      image && image.width > 0 && image.height > 0
        ? image.width / image.height
        : screenAspect;
    const cropX = Math.min(1, screenAspect / imageAspect);
    const cropY = Math.min(1, imageAspect / screenAspect);
    crtThumbnailTexture.repeat.set(cropX, cropY);
    crtThumbnailTexture.offset.set((1 - cropX) / 2, (1 - cropY) / 2);
    crtThumbnailTexture.colorSpace = THREE.SRGBColorSpace;
    crtThumbnailTexture.anisotropy = maxAnisotropy;
    crtThumbnailTexture.needsUpdate = true;
    configureRepeatingTexture(woodFloorTexture, 1.1, 1.45, maxAnisotropy);
    configureRepeatingTexture(wallTexture, 2.2, 1.6, maxAnisotropy);
    wallTexture.center.set(0.5, 0.5);
    wallTexture.rotation = Math.PI / 2;
    configureRepeatingTexture(tableTexture, 1.4, 1.4, maxAnisotropy);
  }, [
    crtThumbnailTexture,
    displayGridTextures,
    dragonTexture,
    maxAnisotropy,
    tableTexture,
    wallTexture,
    woodFloorTexture,
  ]);

  useEffect(() => {
    tableModel.scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const applyTextureToMaterial = (material: THREE.Material) => {
        if (
          !(material instanceof THREE.MeshStandardMaterial) &&
          !(material instanceof THREE.MeshLambertMaterial)
        )
          return;
        material.map = tableTexture;
        material.color.set("#c7956f");
        material.needsUpdate = true;
      };
      if (Array.isArray(child.material)) {
        child.material.forEach(applyTextureToMaterial);
        return;
      }
      applyTextureToMaterial(child.material);
    });
  }, [tableModel, tableTexture]);

  const startPhotoHover = (photo: GalleryPhoto) => {
    if (!photosInteractive || hoveredPhotoIdRef.current === photo.id) return;
    hoveredPhotoIdRef.current = photo.id;
    const group = photoRefs.current[photo.id];
    if (!group) return;
    setInteractiveCursor(true);
    if (reducedMotion) return;
    gsap.killTweensOf(group.scale);
    gsap.killTweensOf(group.position);
    gsap.to(group.scale, {
      x: 1.07,
      y: 1.07,
      z: 1.07,
      duration: 0.18,
      ease: "power2.out",
    });
    gsap.to(group.position, {
      z: photo.position[2] + 0.018,
      duration: 0.18,
      ease: "power2.out",
    });
  };

  const endPhotoHover = (photo: GalleryPhoto) => {
    if (hoveredPhotoIdRef.current !== photo.id) return;
    hoveredPhotoIdRef.current = null;
    const group = photoRefs.current[photo.id];
    if (!group) return;
    setInteractiveCursor(false);
    if (reducedMotion) return;
    gsap.killTweensOf(group.scale);
    gsap.killTweensOf(group.position);
    gsap.to(group.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration: 0.18,
      ease: "power2.out",
    });
    gsap.to(group.position, {
      z: photo.position[2],
      duration: 0.18,
      ease: "power2.out",
    });
  };

  const setArtworkHover = (object: THREE.Object3D, hovered: boolean, baseScale = 1) => {
    const scale = hovered ? baseScale * 1.03 : baseScale;
    setInteractiveCursor(hovered);
    if (reducedMotion) return;
    gsap.killTweensOf(object.scale);
    gsap.to(object.scale, {
      x: scale,
      y: scale,
      z: scale,
      duration: 0.18,
      ease: "power2.out",
    });
  };

  const registerGalleryControl = useCallback((id: string, control: HTMLButtonElement | null) => {
    galleryControls.current[id] = control;
  }, []);

  function activateMedia(id: string, width: number, height: number, photo?: GalleryPhoto) {
    if (!photosInteractive) return;
    const surface = surfaceRefs.current[id];
    const isCRT = id === GALLERY_CRT_ID;
    const display = isCRT ? surface : surface?.parent;
    const hoverGroup = isCRT ? crtRef.current : display?.parent;
    const resetHover = () => {
      hoverGroup?.scale.setScalar(1);
      if (photo) hoverGroup?.position.set(...photo.position);
    };
    if (hoverGroup) {
      gsap.killTweensOf(hoverGroup.scale);
      gsap.killTweensOf(hoverGroup.position);
    }
    if (isCRT) resetHover();
    if (hoveredPhotoIdRef.current === id) hoveredPhotoIdRef.current = null;
    setInteractiveCursor(false);

    const project = () => surface ? projectLandmarkPlane(surface, camera, gl.domElement, width, height) : null;
    const tape = isCRT ? tapeRef.current : null;
    onPhotoSelect(id, {
      initialAnchor: project(),
      getAnchor: () => {
        resetHover();
        return project();
      },
      setLifted: (lifted) => {
        if (!lifted) resetHover();
        if (display) display.visible = !lifted;
      },
      insertTape: tape ? (onInserted) => {
        tape.visible = true;
        tape.position.z = TAPE_START_Z;
        const tween = animateValue(tape.position, {
          z: TAPE_INSERTED_Z,
          duration: 0.31,
          ease: "power2.inOut",
          onComplete: () => {
            tape.visible = false;
            onInserted();
          },
        });
        return () => {
          tween.kill();
          tape.visible = false;
          tape.position.z = TAPE_START_Z;
        };
      } : undefined,
    }, galleryControls.current[id] ?? null);
  }

  function activatePhoto(photo: GalleryPhoto) {
    activateMedia(photo.id, ...photo.size, photo);
  }

  function setControllerHover(hovered: boolean) {
    const holder = controllerRef.current;
    if (!photosInteractive || !holder || controllerHovering.current === hovered) return;
    controllerHovering.current = hovered;
    setInteractiveCursor(hovered);
    if (reducedMotion) return;
    controllerHoverTween.current?.kill();
    const motion = { y: holder.position.y, scale: holder.scale.x };
    controllerHoverTween.current = animateValue(motion, {
      y: controllerShelfY + (hovered ? 0.014 : 0),
      scale: gameCubeControllerScale * (hovered ? 1.07 : 1),
      duration: 0.18,
      ease: "power2.out",
      onUpdate: () => {
        holder.position.y = motion.y;
        holder.scale.setScalar(motion.scale);
      },
    });
  }

  function activateController() {
    const holder = controllerRef.current;
    if (!photosInteractive || !holder) return;
    const pickup = createControllerPickup(
      holder, controllerShelfPosition, gameCubeControllerScale, gameCubeControllerModel, camera, gl.domElement,
    );
    if (!pickup) return;

    controllerHoverTween.current?.kill();
    controllerHoverTween.current = null;
    controllerHovering.current = false;
    setInteractiveCursor(false);
    onControllerSelect(pickup, galleryControls.current.controller ?? null);
  }

  const isDisplayGridHit = <TEvent extends Event>(
    event: ThreeEvent<TEvent>,
  ) => {
    if (!photosInteractive) return false;
    const cabinGroup = cabinInteriorRef.current;
    if (!cabinGroup) return false;
    const localCamera = cabinGroup.worldToLocal(event.ray.origin.clone());
    const localHitPoint = cabinGroup.worldToLocal(event.point.clone());
    const rightInteriorWallX = 0.85;
    const isCameraInsideRightWall = localCamera.x < rightInteriorWallX;
    const isHitInsideRightWall = localHitPoint.x < rightInteriorWallX;
    return isCameraInsideRightWall && isHitInsideRightWall;
  };

  return (
    <group
      visible={visible}
      position={SCENE_ANCHORS.cabin}
      rotation={[0, -0.46, 0]}
      scale={1.28}
      ref={cabinInteriorRef}
    >
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[1.86, 0.22, 3]} />
        <meshStandardMaterial
          color={cabinInterior.floor}
          map={woodFloorTexture}
          roughness={1}
          metalness={0.02}
        />
      </mesh>

      <mesh position={[0, 0.94, -0.8]} receiveShadow>
        <boxGeometry args={[1.86, 1.8, 0.08]} />
        <meshStandardMaterial
          color={cabinInterior.wallBack}
          map={wallTexture}
          roughness={1}
          metalness={0.01}
        />
      </mesh>

      <mesh position={[-0.89, 0.94, -0.08]} receiveShadow>
        <boxGeometry args={[0.08, 1.8, 1.52]} />
        <meshStandardMaterial
          color={cabinInterior.wallSide}
          map={wallTexture}
          roughness={1}
          metalness={0.01}
        />
      </mesh>

      <mesh position={[0.89, 0.94, -0.08]} receiveShadow>
        <boxGeometry args={[0.08, 1.8, 4]} />
        <meshStandardMaterial
          color={cabinInterior.wallSide}
          map={wallTexture}
          roughness={1}
          metalness={0.01}
        />
      </mesh>

      <mesh position={[0, 1.82, -0.08]} receiveShadow>
        <boxGeometry args={[1.86, 0.08, 1.52]} />
        <meshStandardMaterial
          color={cabinInterior.wallSide}
          map={wallTexture}
          roughness={1}
          metalness={0.01}
        />
      </mesh>

      <group
        position={[DESK_X, FLOOR_TOP, -0.3]}
        scale={DESK_SCALE}
        rotation={[0, Math.PI / 2, 0]}
      >
        <primitive object={tableModel.scene} />
      </group>

      <primitive
        object={chairModel}
        position={[-0.255, FLOOR_TOP, CRT_Z]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={0.036}
      />

      <group position={[DESK_X, deskTop, CRT_Z]} rotation={[0, Math.PI + 0.29, 0]} ref={crtRef}>
        <group scale={crtScale}>
          <primitive object={crtModel.scene}>
            <mesh position={[-0.13, 0.618, -0.181]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[1.73, 1.36]} />
              <meshBasicMaterial color="#1a1c1a" toneMapped={false} />
            </mesh>
            <mesh
              ref={(mesh) => { surfaceRefs.current[GALLERY_CRT_ID] = mesh; }}
              position={[-0.13, 0.618, -0.194]}
              rotation={[0, Math.PI, 0]}
            >
              <planeGeometry args={GALLERY_CRT_SCREEN} />
              <meshBasicMaterial color="#e0e5e2" map={crtThumbnailTexture} toneMapped={false} />
            </mesh>
            {/* The compact deck fits between the CRT feet under the bezel. */}
            <group position={[-0.124, -0.41, 0.065]}>
              <mesh>
                <boxGeometry args={[1.28, 0.2, 0.7]} />
                <meshStandardMaterial color="#343539" roughness={0.78} />
              </mesh>
              <mesh position={[-0.017, 0.009, -0.351]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[1.01, 0.109]} />
                <meshBasicMaterial color="#161618" />
              </mesh>
              <group ref={tapeRef} visible={false} position={[-0.017, 0.009, TAPE_START_Z]}>
                <mesh>
                  <boxGeometry args={[0.92, 0.084, 0.46]} />
                  <meshStandardMaterial color="#222125" roughness={0.86} />
                </mesh>
                <mesh position={[0, 0.044, -0.02]}>
                  <boxGeometry args={[0.62, 0.004, 0.22]} />
                  <meshStandardMaterial color="#c3b8a2" roughness={1} />
                </mesh>
              </group>
            </group>
          </primitive>
          <mesh
            position={[0, crtModel.size.y / 2, 0]}
            onPointerEnter={(event) => {
              if (!photosInteractive || !crtRef.current) return;
              event.stopPropagation();
              setArtworkHover(crtRef.current, true);
            }}
            onPointerLeave={() => {
              if (photosInteractive && crtRef.current) setArtworkHover(crtRef.current, false);
            }}
            onClick={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              activateMedia(GALLERY_CRT_ID, ...GALLERY_CRT_SCREEN);
            }}
          >
            <boxGeometry args={[crtModel.size.x + 0.12, crtModel.size.y + 0.12, crtModel.size.z + 0.12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
        <SceneObjectButton
          id={GALLERY_CRT_ID}
          label="Play carolina in my mind"
          position={[0, 0.22, -0.15]}
          enabled={photosInteractive}
          onActivate={() => activateMedia(GALLERY_CRT_ID, ...GALLERY_CRT_SCREEN)}
          onRegister={registerGalleryControl}
        />
      </group>

      {/* The open lid stays clear of the tape as it slides into the CRT. */}
      <CabinPokerCase
        position={[-0.429, deskTop, 0.029]}
        interactive={photosInteractive}
        onSelect={onPokerCaseSelect}
      />

      <group position={[-0.85, 1.085, CRT_Z]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0, DESK_SHELF_DEPTH / 2]} receiveShadow>
          <boxGeometry args={[0.66, DESK_SHELF_THICKNESS, DESK_SHELF_DEPTH]} />
          <meshStandardMaterial color={cabinInterior.shelfWood} />
        </mesh>
        <mesh position={[0, 0.014, DESK_SHELF_DEPTH - 0.004]}>
          <boxGeometry args={[0.66, 0.025, 0.014]} />
          <meshStandardMaterial color={cabinInterior.shelfWood} />
        </mesh>
        <mesh position={[CONTROLLER_STAND_X, (DESK_SHELF_THICKNESS / 2 + CONTROLLER_STAND_TOP) / 2, 0.076]}>
          <boxGeometry args={[0.21, CONTROLLER_STAND_TOP - DESK_SHELF_THICKNESS / 2, 0.108]} />
          <meshStandardMaterial color={cabinInterior.shelfWood} roughness={1} />
        </mesh>
        <mesh position={[CONTROLLER_STAND_X, 0.054, 0.041]}>
          <boxGeometry args={[0.112, 0.052, 0.022]} />
          <meshStandardMaterial color={cabinInterior.shelfWood} roughness={1} />
        </mesh>
        <group
          ref={controllerRef}
          position={controllerShelfPosition}
          rotation={CONTROLLER_SHELF_ROTATION}
          scale={gameCubeControllerScale}
        >
          <primitive object={gameCubeControllerModel.scene} />
          <primitive object={gameCubeControllerModel.moldings.group} />
        </group>
        <group position={controllerShelfPosition} rotation={CONTROLLER_SHELF_ROTATION} scale={gameCubeControllerScale}>
          <mesh
            position={[0, gameCubeControllerModel.size.y / 2, 0]}
            onPointerEnter={(event) => {
              if (!photosInteractive || event.nativeEvent.pointerType !== "mouse") return;
              event.stopPropagation();
              setControllerHover(true);
            }}
            onPointerLeave={(event) => {
              if (event.nativeEvent.pointerType === "mouse") setControllerHover(false);
            }}
            onClick={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              activateController();
            }}
          >
            <boxGeometry args={[gameCubeControllerModel.size.x + 0.25, gameCubeControllerModel.size.y + 0.15, gameCubeControllerModel.size.z + 0.17]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </group>
        <SceneObjectButton
          id="controller"
          label="Pick up GameCube controller"
          position={controllerShelfPosition}
          enabled={photosInteractive}
          onActivate={activateController}
          onRegister={registerGalleryControl}
        />
        {[-0.245, 0.245].map((x) => (
          <mesh key={x} position={[x, -0.04, 0.022]}>
            <boxGeometry args={[0.045, 0.055, 0.046]} />
            <meshStandardMaterial color={cabinInterior.shelfWood} />
          </mesh>
        ))}
        <ShelfBook position={[0.19, 0.029, 0.051]} yaw={0.035} size={[0.14, 0.026, 0.08]} color={cabinInterior.decorBookA} />
        <ShelfBook position={[0.18, 0.053, 0.05]} yaw={-0.09} size={[0.11, 0.022, 0.074]} color={cabinInterior.decorBookB} />
      </group>

      <group position={[0.832, 1.35, -0.43]} rotation={[0, -Math.PI / 2, 0]}>
        {CABIN_DISPLAY_GRIDS.map((artwork, index) => (
          <group
            key={artwork.id}
            position={[index === 0 ? -0.166 : 0.166, 0, 0]}
            onPointerEnter={(event) => {
              if (!isDisplayGridHit(event)) return;
              event.stopPropagation();
              setArtworkHover(event.eventObject, true);
            }}
            onPointerLeave={(event) => {
              if (photosInteractive) setArtworkHover(event.eventObject, false);
            }}
            onClick={(event) => {
              if (!isDisplayGridHit(event)) return;
              event.stopPropagation();
              activateMedia(artwork.id, GALLERY_FRAME_SIZE, GALLERY_FRAME_SIZE);
            }}
          >
            <group>
              <mesh receiveShadow>
                <boxGeometry args={[GALLERY_FRAME_SIZE, GALLERY_FRAME_SIZE, 0.036]} />
                <meshStandardMaterial color={cabinInterior.shelfWood} roughness={0.94} />
              </mesh>
              <mesh ref={(mesh) => { surfaceRefs.current[artwork.id] = mesh; }} position={[0, 0, 0.019]}>
                <planeGeometry args={[GALLERY_FRAME_INSERT, GALLERY_FRAME_INSERT]} />
                <meshBasicMaterial color={GALLERY_GRID_MAT} toneMapped={false} />
              </mesh>
              <mesh geometry={displayGridGeometry[index]} position={[0, 0, 0.02]}>
                <meshBasicMaterial map={displayGridTextures[index]} toneMapped={false} />
              </mesh>
            </group>
            <SceneObjectButton
              id={artwork.id}
              label={`View ${artwork.title}`}
              position={[0, 0, 0.025]}
              enabled={photosInteractive}
              onActivate={() => activateMedia(artwork.id, GALLERY_FRAME_SIZE, GALLERY_FRAME_SIZE)}
              onRegister={registerGalleryControl}
            />
          </group>
        ))}
      </group>

      {[-0.44, 0.44].map((x) => (
        <group key={`sconce-${x}`} position={[x, 1.3, -0.75]}>
          <mesh>
            <cylinderGeometry args={[0.03, 0.03, 0.04, 8]} />
            <meshStandardMaterial color={cabinInterior.lampMetal} flatShading />
          </mesh>
          <mesh position={[0, 0, 0.045]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial
              color={cabinInterior.lampGlow}
              emissive={cabinInterior.lampGlow}
              emissiveIntensity={1.2}
              flatShading
            />
          </mesh>
          <pointLight
            color={cabinInterior.lampGlow}
            intensity={0.85}
            distance={1.6}
            decay={1.8}
            position={[0, -0.08, 0.16]}
            castShadow
            shadow-mapSize-width={512}
            shadow-mapSize-height={512}
          />
        </group>
      ))}

      <group position={[0, 1.66, -0.07]}>
        <mesh>
          <cylinderGeometry args={[0.018, 0.018, 0.18, 8]} />
          <meshStandardMaterial color={cabinInterior.lampMetal} flatShading />
        </mesh>
        <mesh position={[0, -0.14, 0]}>
          <coneGeometry args={[0.18, 0.18, 12]} />
          <meshStandardMaterial color={cabinInterior.lampMetal} flatShading />
        </mesh>
        <mesh position={[0, -0.2, 0]}>
          <sphereGeometry args={[0.05, 10, 10]} />
          <meshStandardMaterial
            color={cabinInterior.lampGlow}
            emissive={cabinInterior.lampGlow}
            emissiveIntensity={0.72}
            flatShading
          />
        </mesh>
        <pointLight
          color={cabinInterior.lampGlow}
          intensity={0.64}
          distance={2.3}
          decay={1.8}
          position={[0, -0.29, 0]}
          castShadow
        />
      </group>

      <GalleryShelves />

      <group position={[0.25, 0.53, -0.76 + DRAGON_FRAME_DEPTH / 2]} ref={dragonFrameRef}>
        <group>
          <mesh position={[0, 0, -0.006]}>
            <boxGeometry args={[DRAGON_PRINT_WIDTH, DRAGON_PRINT_HEIGHT, 0.006]} />
            <meshStandardMaterial color="#785e48" roughness={0.94} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * (DRAGON_FRAME_WIDTH - DRAGON_FRAME_BORDER) / 2, 0, 0]}>
                <boxGeometry args={[DRAGON_FRAME_BORDER, DRAGON_FRAME_HEIGHT, DRAGON_FRAME_DEPTH]} />
                <meshStandardMaterial color={DRAGON_WALNUT} roughness={0.78} />
              </mesh>
              <mesh position={[0, side * (DRAGON_FRAME_HEIGHT - DRAGON_FRAME_BORDER) / 2, 0]}>
                <boxGeometry args={[DRAGON_PRINT_WIDTH, DRAGON_FRAME_BORDER, DRAGON_FRAME_DEPTH]} />
                <meshStandardMaterial color={DRAGON_WALNUT} roughness={0.78} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0, 0.006]}>
            <planeGeometry args={[DRAGON_PRINT_WIDTH, DRAGON_PRINT_HEIGHT]} />
            <meshBasicMaterial map={dragonTexture} toneMapped={false} />
          </mesh>
          <mesh
            ref={(mesh) => { surfaceRefs.current[DRAGON_GATE_ARTWORK.id] = mesh; }}
            position={[0, 0, DRAGON_FRAME_DEPTH / 2]}
            onPointerEnter={(event) => {
              if (!photosInteractive || !dragonFrameRef.current) return;
              event.stopPropagation();
              setArtworkHover(dragonFrameRef.current, true);
            }}
            onPointerLeave={() => {
              if (photosInteractive && dragonFrameRef.current) setArtworkHover(dragonFrameRef.current, false);
            }}
            onClick={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              activateMedia(DRAGON_GATE_ARTWORK.id, ...DRAGON_FRAME_SIZE);
            }}
          >
            <planeGeometry args={DRAGON_FRAME_SIZE} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </group>
        <SceneObjectButton
          id={DRAGON_GATE_ARTWORK.id}
          label={`View ${DRAGON_GATE_ARTWORK.title}`}
          position={[0, 0, 0.013]}
          enabled={photosInteractive}
          onActivate={() => activateMedia(DRAGON_GATE_ARTWORK.id, ...DRAGON_FRAME_SIZE)}
          onRegister={registerGalleryControl}
        />
      </group>

      {GALLERY_PHOTOS.map((photo) => (
        <group
          key={photo.id}
          position={photo.position}
          rotation={[0, 0, photo.rotation]}
          ref={(group) => {
            photoRefs.current[photo.id] = group;
          }}
        >
          <group>
            <mesh ref={(mesh) => { surfaceRefs.current[photo.id] = mesh; }}>
              <planeGeometry args={photo.size} />
              <meshBasicMaterial color={cabinInterior.photoPaper} />
            </mesh>
            <mesh name={`gallery-photo-${photo.id}`} position={[0, 0, 0.001]}>
              <planeGeometry args={[photo.size[0] - 2 * GALLERY_PRINT_INSET, photo.size[1] - 2 * GALLERY_PRINT_INSET]} />
              <meshBasicMaterial color="#e0d7ca" map={galleryTextureBySrc[photo.textureSrc]} toneMapped={false} />
            </mesh>
          </group>
          <mesh
            position={[photo.pinOffsetX, photo.size[1] * 0.5 + 0.012, 0.004]}
            castShadow
          >
            <cylinderGeometry args={[0.007, 0.007, 0.012, 10]} />
            <meshStandardMaterial
              color={cabinInterior.lampMetal}
              roughness={0.45}
              metalness={0.5}
            />
          </mesh>
          <mesh
            position={[0, 0, 0.012]}
            onPointerEnter={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              startPhotoHover(photo);
            }}
            onPointerMove={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              startPhotoHover(photo);
            }}
            onPointerLeave={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              endPhotoHover(photo);
            }}
            onClick={(event) => {
              if (!photosInteractive) return;
              event.stopPropagation();
              activatePhoto(photo);
            }}
          >
            <boxGeometry
              args={[photo.size[0] + 0.026, photo.size[1] + 0.026, 0.028]}
            />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <SceneObjectButton
            id={photo.id}
            label={`View ${photo.title}`}
            position={[0, 0, 0.025]}
            enabled={photosInteractive}
            onActivate={() => activatePhoto(photo)}
            onRegister={registerGalleryControl}
          />
        </group>
      ))}
    </group>
  );
});
