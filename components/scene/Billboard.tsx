'use client';

import { useTexture } from '@react-three/drei';
import { memo, useEffect, useImperativeHandle, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { MathUtils, MeshStandardMaterial, ShaderChunk, Vector3, type Group, type Mesh, type Vector3Tuple } from 'three';
import { PALETTE, SCENE_ANCHORS } from '@/config/sceneConfig';
import { VISUAL_TOKENS } from '@/config/visualTokens';
import { EXPERIENCE_RECORD } from './experienceData';
import { createExperiencePatch, EXPERIENCE_PATCH_HEIGHT, EXPERIENCE_PATCH_WIDTH, type ExperiencePatchesHandle } from './experiencePatch';
import { LandmarkTitle } from './LandmarkTitle';
import type { BoardTimelineAnchor } from './LandmarkTimeline';
import { projectLandmarkPlane } from './landmarkProjection';
import { SceneObjectButton } from './SceneObjectButton';
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from './landmarkPointer';

const TOP_ROW_Y = 1.92;
const BOARD_ROLES = [
  { id: '3c-institute', position: [-0.64, TOP_ROW_Y, 0.16], rotation: -0.075 },
  { id: 'unc-cs', position: [0, TOP_ROW_Y, 0.16], rotation: 0.035 },
  { id: 'kinetik', position: [0.64, TOP_ROW_Y, 0.16], rotation: 0.08 },
  { id: 'podcast-your-way', position: [-0.32, 1.4, 0.16], rotation: -0.045 },
  { id: 'the-nexus', position: [0.32, 1.4, 0.16], rotation: 0.055 },
] satisfies { id: string; position: Vector3Tuple; rotation: number }[];

const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? 'pointer' : 'auto';
};

const softenBoardPointLighting: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  // The amber accent in LightingAtmosphere sits about 0.3 units from the board.
  // Limit its near-field intensity on the backing only.
  const lights = ShaderChunk.lights_pars_begin.replace(
    'getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay )',
    'getDistanceAttenuation( max( lightDistance, 1.2 ), pointLight.distance, pointLight.decay )',
  );
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>', lights);
};

type BillboardProps = {
  interactiveEnabled: boolean;
  hovered: boolean;
  showRoleControls: boolean;
  rolesInteractive: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
  onRoleClick: (entryId: string) => void;
  onRoleControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  onTimelineAnchorChange: (anchor: BoardTimelineAnchor | null) => void;
  patchesHandleRef: RefObject<ExperiencePatchesHandle | null>;
  reducedMotion: boolean;
};

export const Billboard = memo(function Billboard({
  interactiveEnabled,
  hovered,
  showRoleControls,
  rolesInteractive,
  onHoverChange,
  onClick,
  onRoleClick,
  onRoleControlRegister,
  onTimelineAnchorChange,
  patchesHandleRef,
  reducedMotion,
}: BillboardProps) {
  const billboard = VISUAL_TOKENS.scene.billboard;
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const viewport = useThree((state) => state.size);
  const boardRef = useRef<Group>(null);
  const lastTimelineAnchor = useRef<BoardTimelineAnchor | null>(null);
  const timelinePoints = useMemo(() => [new Vector3(), new Vector3(), new Vector3()], []);
  const patchMeshes = useRef<Record<string, Mesh | null>>({});
  const hoveredRoleId = useRef<string | null>(null);
  const boardMaterialRef = useRef<MeshStandardMaterial>(null);
  const logos = useTexture(BOARD_ROLES.map(({ id }) => EXPERIENCE_RECORD[id].placeholderImageSrc));
  const patches = useMemo(() => logos.map((logo, index) => {
    const patch = createExperiencePatch(logo.image as HTMLImageElement, BOARD_ROLES[index].id);
    patch.texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return patch;
  }), [gl, logos]);
  useEffect(() => () => patches.forEach(({ texture }) => texture.dispose()), [patches]);

  const frameWood = useMemo(
    () => new MeshStandardMaterial({ color: PALETTE.billboardFrame, roughness: 0.86, flatShading: true }),
    []
  );
  useEffect(() => () => frameWood.dispose(), [frameWood]);

  useImperativeHandle(patchesHandleRef, () => ({
    capture(entryId, fromTimeline = false) {
      const mesh = patchMeshes.current[entryId];
      const patch = patches[BOARD_ROLES.findIndex(({ id }) => id === entryId)];
      if ((!rolesInteractive && !fromTimeline) || !mesh || !patch) return null;

      const getAnchor = () => projectLandmarkPlane(mesh, camera, gl.domElement, EXPERIENCE_PATCH_WIDTH, EXPERIENCE_PATCH_HEIGHT);
      const initialAnchor = getAnchor();
      hoveredRoleId.current = null;
      setInteractiveCursor(false);
      return {
        artwork: patch.artwork,
        initialAnchor,
        getAnchor,
        setLifted(lifted) {
          mesh.scale.setScalar(1);
          mesh.position.z = 0;
          mesh.visible = !lifted;
        },
      };
    },
  }), [camera, gl, patches, rolesInteractive]);

  useFrame(({ clock }, delta) => {
    const board = boardRef.current;
    if (showRoleControls && board && viewport.width && viewport.height) {
      board.updateWorldMatrix(true, false);
      camera.updateWorldMatrix(true, false);
      const project = (point: Vector3, x: number, y: number, z: number) => {
        point.set(x, y, z).applyMatrix4(board.matrixWorld).project(camera);
        point.x = Math.round(viewport.left + (point.x + 1) * viewport.width / 2);
        point.y = Math.round(viewport.top + (1 - point.y) * viewport.height / 2);
        return point;
      };
      const left = project(timelinePoints[0], -0.86, 1.105, 0.15);
      const right = project(timelinePoints[1], 0.86, 1.105, 0.15);
      const patchHitBottom = project(timelinePoints[2], -0.35, 1.17, 0.19);
      const topOfYarn = Math.min(left.y, right.y);
      const anchor = {
        left: left.x,
        y: left.y,
        width: Math.hypot(right.x - left.x, right.y - left.y),
        angle: Math.atan2(right.y - left.y, right.x - left.x),
        // Extend the hit targets downward when space below the patches gets tight.
        hitOffset: MathUtils.clamp(patchHitBottom.y + 24 - topOfYarn, 0, 22),
        reserve: Math.max(0, viewport.top + viewport.height - topOfYarn + 24),
      };
      const previous = lastTimelineAnchor.current;
      if (!previous || previous.left !== anchor.left || previous.y !== anchor.y ||
        previous.width !== anchor.width || previous.angle !== anchor.angle ||
        previous.hitOffset !== anchor.hitOffset || previous.reserve !== anchor.reserve) {
        lastTimelineAnchor.current = anchor;
        onTimelineAnchorChange(anchor);
      }
    } else if (lastTimelineAnchor.current) {
      lastTimelineAnchor.current = null;
      onTimelineAnchorChange(null);
    }

    if (!reducedMotion && boardMaterialRef.current && !hovered) {
      const pulse = (Math.sin(clock.getElapsedTime() * 3.5) + 1) * 0.5;
      boardMaterialRef.current.emissiveIntensity = 0.06 + pulse * 0.015;
    }

    for (const { id } of BOARD_ROLES) {
      const mesh = patchMeshes.current[id];
      if (!mesh) continue;
      const raised = !reducedMotion && rolesInteractive && hoveredRoleId.current === id;
      // Keep the resting layout exact as a selected patch returns to the board.
      if (!raised && (!mesh.visible || !rolesInteractive)) {
        mesh.scale.setScalar(1);
        mesh.position.z = 0;
      } else {
        mesh.scale.setScalar(MathUtils.damp(mesh.scale.x, raised ? 1.08 : 1, 24, delta));
        mesh.position.z = MathUtils.damp(mesh.position.z, raised ? 0.022 : 0, 24, delta);
      }
    }
  });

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
      ref={boardRef}
      position={SCENE_ANCHORS.billboard}
      rotation={[0, 0.42, 0]}
      onPointerEnter={interactiveEnabled ? handlePointerEnter : undefined}
      onPointerLeave={interactiveEnabled ? handlePointerLeave : undefined}
      onClick={interactiveEnabled || showRoleControls ? handleClick : undefined}
    >
      <mesh position={[-1.04, 0.88, -0.02]} material={frameWood} castShadow>
        <boxGeometry args={[0.16, 1.78, 0.16]} />
      </mesh>
      <mesh position={[1.04, 0.88, -0.02]} material={frameWood} castShadow>
        <boxGeometry args={[0.16, 1.78, 0.16]} />
      </mesh>
      <mesh position={[0, 2.3825, 0.065]} material={frameWood} castShadow>
        <boxGeometry args={[2.38, 0.295, 0.16]} />
      </mesh>
      <mesh position={[0, 2.5, 0.147]}>
        <boxGeometry args={[2.32, 0.025, 0.01]} />
        <meshStandardMaterial color={billboard.frameEdge} roughness={0.86} />
      </mesh>
      <LandmarkTitle position={[0, 2.36, 0.146]} size={[1.64, 0.25]} fontSize={0.238} painted>
        Experience
      </LandmarkTitle>
      <mesh position={[-1.055, 1.7, 0.058]} material={frameWood}>
        <boxGeometry args={[0.11, 1.34, 0.16]} />
      </mesh>
      <mesh position={[1.055, 1.7, 0.058]} material={frameWood}>
        <boxGeometry args={[0.11, 1.34, 0.16]} />
      </mesh>
      <mesh position={[0, 0.99, 0.058]} material={frameWood}>
        <boxGeometry args={[2.22, 0.08, 0.16]} />
      </mesh>

      <mesh
        position={[0, 1.72, 0.05]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[2.18, 1.46, 0.1]} />
        <meshStandardMaterial
          ref={boardMaterialRef}
          onBeforeCompile={softenBoardPointLighting}
          color={hovered ? billboard.backingHover : PALETTE.billboardFace}
          emissive={hovered ? billboard.emissiveHover : billboard.emissiveIdle}
          emissiveIntensity={hovered ? 0.18 : 0.06}
          roughness={1}
          flatShading
        />
      </mesh>
      {BOARD_ROLES.map(({ id, position, rotation }, index) => {
        const entry = EXPERIENCE_RECORD[id];
        return (
          <group key={id} position={position} rotation={[0, 0, rotation]}>
            <mesh
              ref={(mesh) => { patchMeshes.current[id] = mesh; }}
            >
              <planeGeometry args={[EXPERIENCE_PATCH_WIDTH, EXPERIENCE_PATCH_HEIGHT]} />
              <meshBasicMaterial map={patches[index].texture} alphaTest={0.45} toneMapped={false} />
            </mesh>
            <mesh position={[0.005, EXPERIENCE_PATCH_HEIGHT / 2 - 0.029, 0.018]}>
              <sphereGeometry args={[0.017, 6, 6]} />
              <meshStandardMaterial color={billboard.notePin} roughness={0.42} flatShading />
            </mesh>
            {showRoleControls && (
              <SceneObjectButton
                id={id}
                label={`${entry.company}, ${entry.role}`}
                position={[0, 0, 0]}
                enabled={rolesInteractive}
                onActivate={() => onRoleClick(id)}
                onRegister={onRoleControlRegister}
              />
            )}
            {rolesInteractive && (
              <mesh
                position={[0, 0, 0.03]}
                onPointerMove={(event) => {
                  event.stopPropagation();
                  hoveredRoleId.current = id;
                  setInteractiveCursor(true);
                }}
                onPointerLeave={() => {
                  if (hoveredRoleId.current !== id) return;
                  hoveredRoleId.current = null;
                  setInteractiveCursor(false);
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  if (event.delta <= LANDMARK_CLICK_SLOP) onRoleClick(id);
                }}
              >
                <planeGeometry args={[EXPERIENCE_PATCH_WIDTH + 0.05, EXPERIENCE_PATCH_HEIGHT + 0.05]} />
                <meshBasicMaterial colorWrite={false} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
});
