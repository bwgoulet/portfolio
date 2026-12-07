'use client';

import { useGLTF, useTexture } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import * as THREE from 'three';
import introImage from '@/public/introimage.jpg';
import {
  ClampToEdgeWrapping,
  DoubleSide,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  type Group
} from 'three';
import { ISLAND_GROUND_INTERACTION_MIN_Y, SCENE_ANCHORS } from '@/config/sceneConfig';
import {
  createIntroductionLabel,
  createIntroductionNote,
  INTRO_NOTE_SIZE,
  INTRO_PORTRAIT_HEIGHT,
  INTRO_PORTRAIT_WIDTH,
  INTRO_PRINT_SIZE,
  type IntroductionHandle,
} from './introductionPresentation';
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from './landmarkPointer';
import { projectLandmarkPlane } from './landmarkProjection';
import { SceneObjectButton } from './SceneObjectButton';
import type { InteractiveTarget } from './types';

const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? 'pointer' : 'auto';
};

const isAboveIslandGround = (worldY: number) => worldY >= ISLAND_GROUND_INTERACTION_MIN_Y;

const clearTextureSlot = (material: THREE.Material, slot: string) => {
  if (!(slot in material)) return;
  (material as THREE.Material & Record<string, unknown>)[slot] = null;
};

const stripMaterialToDiffuseMap = (material: THREE.Material) => {
  if (!(material instanceof THREE.MeshStandardMaterial) && !(material instanceof THREE.MeshLambertMaterial)) return material;
  const nextMaterial = material.clone();
  ['normalMap', 'bumpMap', 'displacementMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'].forEach((slot) =>
    clearTextureSlot(nextMaterial, slot)
  );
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

const updateBackpackHoverState = (scene: THREE.Object3D, hovered: boolean) => {
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      material.emissive.set(hovered ? '#2d3742' : '#171d24');
      material.emissiveIntensity = hovered ? 0.16 : 0.04;
      material.needsUpdate = true;
    });
  });
};

type IntroductionLandmarkProps = {
  interactiveEnabled: boolean;
  detailInteractiveEnabled?: boolean;
  showDetailControls: boolean;
  hoverEnabled?: boolean;
  hovered: boolean;
  keyCardHovered: boolean;
  onHoverChange: (hovered: boolean) => void;
  onKeyCardHoverChange: (hovered: boolean) => void;
  onKeyCardFocusChange: (focused: boolean) => void;
  onKeyCardClick: () => void;
  onDetailControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  onClick: (target: InteractiveTarget) => void;
  landmarkRef: RefObject<Group | null>;
  introHandleRef: RefObject<IntroductionHandle | null>;
  portraitLifted: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
};

export const IntroductionLandmark = memo(function IntroductionLandmark({
  interactiveEnabled,
  detailInteractiveEnabled = false,
  showDetailControls,
  hoverEnabled = interactiveEnabled,
  hovered,
  keyCardHovered,
  onHoverChange,
  onKeyCardHoverChange,
  onKeyCardFocusChange,
  onKeyCardClick,
  onDetailControlRegister,
  onClick,
  landmarkRef,
  introHandleRef,
  portraitLifted,
  position = SCENE_ANCHORS.introductionLandmark,
  rotation = [0, -0.1, 0],
  scale = 1,
}: IntroductionLandmarkProps) {
  const portraitGroupRef = useRef<Group>(null);
  const portraitFrameRef = useRef<THREE.Mesh>(null);
  const noteRef = useRef<THREE.Mesh>(null);
  const labelArtwork = useMemo(createIntroductionLabel, []);
  const noteArtwork = useMemo(createIntroductionNote, []);
  const introTexture = useTexture(introImage.src);
  const backpackGltf = useGLTF('/models/Backpack.glb');
  const keyCardGltf = useGLTF('/models/Pickup Key Card.glb');
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const isBackpackHovered = hovered && interactiveEnabled;

  const backpackModel = useMemo(() => {
    const model = backpackGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(model);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= bounds.min.y;
    return model;
  }, [backpackGltf.scene]);

  const keyCardModel = useMemo(() => {
    const model = keyCardGltf.scene.clone(true);
    forceDiffuseOnlyOnSceneMaterials(model);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      // A GLTF can contain several overlapping meshes. Let the single, stable
      // hit area below own pointer events instead of firing once per mesh.
      child.raycast = () => undefined;
    });
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= bounds.min.y;
    return model;
  }, [keyCardGltf.scene]);

  const keyCardHitArea = useMemo(() => {
    keyCardModel.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(keyCardModel);
    return {
      center: bounds.getCenter(new THREE.Vector3()),
      size: bounds.getSize(new THREE.Vector3()).multiplyScalar(1.1)
    };
  }, [keyCardModel]);

  useEffect(() => {
    updateBackpackHoverState(backpackModel, isBackpackHovered);
  }, [backpackModel, isBackpackHovered]);

  useEffect(() => {
    updateBackpackHoverState(keyCardModel, keyCardHovered);
  }, [keyCardHovered, keyCardModel]);

  useEffect(() => {
    const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
    introTexture.colorSpace = SRGBColorSpace;
    introTexture.minFilter = LinearMipmapLinearFilter;
    introTexture.anisotropy = maxAnisotropy;
    introTexture.wrapS = ClampToEdgeWrapping;
    introTexture.wrapT = ClampToEdgeWrapping;
    introTexture.needsUpdate = true;
  }, [gl, introTexture]);

  useImperativeHandle(introHandleRef, () => ({
    capture() {
      const group = portraitGroupRef.current;
      const frame = portraitFrameRef.current;
      const note = noteRef.current;
      if (!group || !frame || !note) return null;

      return {
        portrait: projectLandmarkPlane(frame, camera, gl.domElement, ...INTRO_PRINT_SIZE),
        note: projectLandmarkPlane(note, camera, gl.domElement, ...INTRO_NOTE_SIZE),
        noteArtwork,
        setLifted(lifted) {
          group.visible = !lifted;
          note.visible = !lifted;
        },
      };
    },
  }), [camera, gl, noteArtwork]);

  const handleIntroductionHover = (event: ThreeEvent<PointerEvent>) => {
    const aboveGround = isAboveIslandGround(event.point.y);
    if (aboveGround) event.stopPropagation();
    onHoverChange(aboveGround);
    setInteractiveCursor(aboveGround);
  };

  const handleIntroductionLeave = (event: ThreeEvent<PointerEvent>) => {
    if (pointerRemainsOnTarget(event)) return;
    onHoverChange(false);
    setInteractiveCursor(false);
  };

  const handleIntroductionClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isAboveIslandGround(event.point.y)) return;
    event.stopPropagation();
    if (event.delta > LANDMARK_CLICK_SLOP) return;
    onHoverChange(false);
    setInteractiveCursor(false);
    onClick('introduction');
  };

  return (
    <group
      ref={landmarkRef}
      position={position}
      rotation={rotation}
      scale={scale}
      onPointerMove={hoverEnabled || detailInteractiveEnabled ? handleIntroductionHover : undefined}
      onPointerLeave={hoverEnabled || detailInteractiveEnabled ? handleIntroductionLeave : undefined}
      onClick={interactiveEnabled || detailInteractiveEnabled ? handleIntroductionClick : undefined}
    >
      <group position={[-.15, 0, 1]} scale={isBackpackHovered ? 1.03 : 1}>
        <primitive object={backpackModel} />
        {showDetailControls && (
          <SceneObjectButton
            id="introduction"
            label="Read Introduction"
            position={[-0.2, 0.32, 0.42]}
            enabled={detailInteractiveEnabled}
            onActivate={() => onClick('introduction')}
            onRegister={onDetailControlRegister}
          />
        )}
        <group
          position={[0.07, 0.32, 0.4]}
          rotation={[0, 0, -1.55]}
          scale={0.25}
          onPointerMove={detailInteractiveEnabled ? (event) => {
            if (!isAboveIslandGround(event.point.y)) return;
            event.stopPropagation();
            onHoverChange(false);
            onKeyCardHoverChange(true);
            setInteractiveCursor(true);
          } : undefined}
          onPointerLeave={detailInteractiveEnabled ? () => {
            onKeyCardHoverChange(false);
            setInteractiveCursor(false);
          } : undefined}
          onClick={detailInteractiveEnabled ? (event) => {
            if (!isAboveIslandGround(event.point.y)) return;
            event.stopPropagation();
            if (event.delta > LANDMARK_CLICK_SLOP) return;
            onKeyCardHoverChange(false);
            setInteractiveCursor(false);
            onKeyCardClick();
          } : undefined}
        >
          <group scale={keyCardHovered ? 1.1 : 1}>
            <primitive object={keyCardModel} />
          </group>
          <mesh position={keyCardHitArea.center}>
            <boxGeometry args={[keyCardHitArea.size.x, keyCardHitArea.size.y, keyCardHitArea.size.z]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          {showDetailControls && (
            <SceneObjectButton
              id="resume"
              label="Resume & contact"
              position={keyCardHitArea.center.toArray()}
              enabled={detailInteractiveEnabled}
              onActivate={onKeyCardClick}
              onRegister={onDetailControlRegister}
              onFocusChange={onKeyCardFocusChange}
            />
          )}
        </group>
        <mesh position={[-0.02, 0.72, 0.408]} rotation={[0.04, 0, 0]}>
          <planeGeometry args={[0.65, 0.151]} />
          <meshBasicMaterial alphaTest={0.45} toneMapped={false} side={DoubleSide}>
            <canvasTexture attach="map" args={[labelArtwork]} colorSpace={SRGBColorSpace} />
          </meshBasicMaterial>
        </mesh>

        <mesh ref={noteRef} position={[-0.33, 0.325, 0.405]} rotation={[0.04, 0, -0.12]} visible={!portraitLifted}>
          <planeGeometry args={INTRO_NOTE_SIZE} />
          <meshBasicMaterial alphaTest={0.45} toneMapped={false} side={DoubleSide}>
            <canvasTexture attach="map" args={[noteArtwork]} colorSpace={SRGBColorSpace} />
          </meshBasicMaterial>
        </mesh>

        <group
          ref={portraitGroupRef}
          visible={!portraitLifted}
          position={[-0.2, 0.32, 0.42]}
          rotation={[0.06, 0, 0]}
          scale={0.5}
        >
          <mesh>
            <planeGeometry args={[INTRO_PORTRAIT_WIDTH, INTRO_PORTRAIT_HEIGHT]} />
            <meshBasicMaterial
              map={introTexture}
              side={DoubleSide}
              toneMapped={false}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>

          <mesh ref={portraitFrameRef} position={[0, 0, -0.01]}>
            <planeGeometry args={INTRO_PRINT_SIZE} />
            <meshBasicMaterial color={hovered && detailInteractiveEnabled ? '#ffefd3' : '#f3e1be'} toneMapped={false} side={DoubleSide} />
          </mesh>
        </group>
      </group>
    </group>
  );
});

useGLTF.preload('/models/Backpack.glb');
useGLTF.preload('/models/Pickup Key Card.glb');
