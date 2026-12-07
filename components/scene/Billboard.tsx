'use client';

import { Html } from '@react-three/drei';
import gsap from 'gsap';
import Image from 'next/image';
import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { RefObject } from 'react';
import { Group, MeshStandardMaterial, ShaderChunk, Vector3, type Camera, type Mesh } from 'three';
import { MOTION_TIERS, PALETTE, SCENE_ANCHORS } from '@/config/sceneConfig';
import { VISUAL_TOKENS } from '@/config/visualTokens';
import { LandmarkTitle } from './LandmarkTitle';
import { SceneObjectButton } from './SceneObjectButton';
import { LANDMARK_CLICK_SLOP, pointerRemainsOnTarget } from './landmarkPointer';
import { PROJECT_NOTES } from './projectNotes';

const setInteractiveCursor = (isPointer: boolean) => {
  document.body.style.cursor = isPointer ? 'pointer' : 'auto';
};

const paperWidth = 0.38;
const paperHeight = 0.28;
const paperDepth = 0.014;
const paperZ = 0.005;

const softenBoardPointLighting: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  // The amber accent in LightingAtmosphere sits about 0.3 units from the board.
  // Limit its near-field intensity on the backing and paper only.
  const lights = ShaderChunk.lights_pars_begin.replace(
    'getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay )',
    'getDistanceAttenuation( max( lightDistance, 1.2 ), pointLight.distance, pointLight.decay )',
  );
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>', lights);
};

type ScreenPoint = { x: number; y: number };
export type NoteAnchor = [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];

export type BillboardNoteOrigin = {
  initialAnchor: NoteAnchor | null;
  getAnchor: () => NoteAnchor | null;
  setLifted: (lifted: boolean) => void;
  preview: { src: string; width: number; height: number } | null;
};

export type BillboardNotesHandle = {
  capture: (noteId: string) => BillboardNoteOrigin | null;
};

function projectPaper(group: Group, camera: Camera, canvas: HTMLCanvasElement): NoteAnchor | null {
  if (!group.parent || !canvas.isConnected || document.visibilityState === 'hidden') return null;
  const viewport = canvas.getBoundingClientRect();
  if (!viewport.width || !viewport.height) return null;

  group.updateWorldMatrix(true, false);
  camera.updateWorldMatrix(true, false);
  const project = (x: number, y: number) => new Vector3(x, y, paperZ + paperDepth / 2)
    .applyMatrix4(group.matrixWorld)
    .project(camera);
  const corners = [
    project(-paperWidth / 2, paperHeight / 2),
    project(paperWidth / 2, paperHeight / 2),
    project(-paperWidth / 2, -paperHeight / 2),
    project(paperWidth / 2, -paperHeight / 2),
  ] as const;
  if (corners.some(({ x, y, z }) => !Number.isFinite(x) || !Number.isFinite(y) || z < -1 || z > 1)) return null;

  const toScreen = ({ x, y }: Vector3) => ({
    x: viewport.left + (x + 1) * viewport.width / 2,
    y: viewport.top + (1 - y) * viewport.height / 2,
  });
  const anchor: NoteAnchor = [toScreen(corners[0]), toScreen(corners[1]), toScreen(corners[2]), toScreen(corners[3])];
  const xs = anchor.map(({ x }) => x);
  const ys = anchor.map(({ y }) => y);
  const left = Math.max(0, viewport.left, Math.min(...xs));
  const right = Math.min(window.innerWidth, viewport.right, Math.max(...xs));
  const top = Math.max(0, viewport.top, Math.min(...ys));
  const bottom = Math.min(window.innerHeight, viewport.bottom, Math.max(...ys));
  return right - left >= 8 && bottom - top >= 8 ? anchor : null;
}

type BillboardProps = {
  interactiveEnabled: boolean;
  hovered: boolean;
  notesInteractive: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
  onNoteClick: (noteId: string) => void;
  onNoteControlRegister: (id: string, control: HTMLButtonElement | null) => void;
  activeNoteId: string | null;
  hideThumbnails: boolean;
  billboardRef: RefObject<Group | null>;
  notesHandleRef: RefObject<BillboardNotesHandle | null>;
  reducedMotion: boolean;
};

export const Billboard = memo(function Billboard({
  interactiveEnabled,
  hovered,
  notesInteractive,
  onHoverChange,
  onClick,
  onNoteClick,
  onNoteControlRegister,
  activeNoteId,
  hideThumbnails,
  billboardRef,
  notesHandleRef,
  reducedMotion
}: BillboardProps) {
  const billboard = VISUAL_TOKENS.scene.billboard;
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const noteRefs = useRef<Record<string, Group | null>>({});
  const paperRefs = useRef<Record<string, Mesh | null>>({});
  const previewRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const hoveredNoteIdRef = useRef<string | null>(null);
  const hoverPausedRef = useRef(false);
  const pointerPositionRef = useRef<ScreenPoint | null>(null);
  const [showKeyboardFocus, setShowKeyboardFocus] = useState(false);
  const boardMaterialRef = useRef<MeshStandardMaterial>(null);
  const frameWood = useMemo(
    () => new MeshStandardMaterial({ color: PALETTE.billboardFrame, roughness: 0.86, flatShading: true }),
    []
  );
  useEffect(() => () => frameWood.dispose(), [frameWood]);

  useEffect(() => {
    const handlePointerMove = ({ clientX, clientY }: PointerEvent) => {
      const previous = pointerPositionRef.current;
      if (previous?.x === clientX && previous.y === clientY) return;
      pointerPositionRef.current = { x: clientX, y: clientY };
      hoverPausedRef.current = false;
    };
    const handlePointerDown = ({ clientX, clientY }: PointerEvent) => {
      pointerPositionRef.current = { x: clientX, y: clientY };
      setShowKeyboardFocus(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.altKey && !event.ctrlKey) setShowKeyboardFocus(true);
    };

    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  const resetNoteHover = () => {
    // A raycast can hit the restored note before the visitor moves the pointer.
    hoverPausedRef.current = true;
    hoveredNoteIdRef.current = null;
    setInteractiveCursor(false);
    for (const note of PROJECT_NOTES) {
      const group = noteRefs.current[note.id];
      if (!group) continue;
      gsap.killTweensOf(group.scale);
      gsap.killTweensOf(group.position);
      group.scale.setScalar(1);
      group.position.set(...note.position);
      group.rotation.set(0, 0, note.rotation);
    }
  };

  const startNoteHover = (noteId: string) => {
    if (!notesInteractive || hoverPausedRef.current || hoveredNoteIdRef.current === noteId) return;
    hoveredNoteIdRef.current = noteId;
    setInteractiveCursor(true);
    const note = PROJECT_NOTES.find((entry) => entry.id === noteId);
    const group = noteRefs.current[noteId];
    if (!group || !note) return;
    gsap.killTweensOf(group.scale);
    gsap.killTweensOf(group.position);
    gsap.to(group.scale, { x: 1.08, y: 1.08, z: 1.08, duration: MOTION_TIERS.micro.hoverPopDuration, ease: MOTION_TIERS.micro.ease });
    gsap.to(group.position, { z: note.position[2] + 0.028, duration: MOTION_TIERS.micro.hoverPopDuration, ease: MOTION_TIERS.micro.ease });
  };

  const endNoteHover = (noteId: string) => {
    if (hoveredNoteIdRef.current !== noteId) return;
    hoveredNoteIdRef.current = null;
    setInteractiveCursor(false);
    const note = PROJECT_NOTES.find((entry) => entry.id === noteId);
    const group = noteRefs.current[noteId];
    if (!group || !note) return;
    gsap.killTweensOf(group.scale);
    gsap.killTweensOf(group.position);
    gsap.to(group.scale, { x: 1, y: 1, z: 1, duration: MOTION_TIERS.micro.hoverPopDuration, ease: MOTION_TIERS.micro.ease });
    gsap.to(group.position, { z: note.position[2], duration: MOTION_TIERS.micro.hoverPopDuration, ease: MOTION_TIERS.micro.ease });
  };

  useImperativeHandle(notesHandleRef, () => ({
    capture(noteId) {
      const group = noteRefs.current[noteId];
      const paper = paperRefs.current[noteId];
      const previewElement = previewRefs.current[noteId];
      if (!notesInteractive || activeNoteId || !group || !paper) return null;

      const getAnchor = () => projectPaper(group, camera, gl.domElement);
      const initialAnchor = getAnchor();
      const image = previewElement?.querySelector('img');
      const preview = !hideThumbnails && image?.complete && image.naturalWidth ? {
        src: image.currentSrc || image.src,
        // Drei displays this preview at 1.2 / 400 world units per CSS pixel.
        width: image.offsetWidth * 3,
        height: image.offsetHeight * 3,
      } : null;

      return {
        initialAnchor,
        getAnchor,
        preview,
        setLifted(lifted) {
          resetNoteHover();
          paper.visible = !lifted;
          if (previewElement) previewElement.style.visibility = lifted ? 'hidden' : '';
        },
      };
    },
  }));

  useFrame(({ clock }) => {
    if (!reducedMotion && boardMaterialRef.current && !hovered) {
      const pulse = (Math.sin(clock.getElapsedTime() * 3.5) + 1) * 0.5;
      boardMaterialRef.current.emissiveIntensity = 0.06 + pulse * 0.015;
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
      ref={billboardRef}
      position={SCENE_ANCHORS.billboard}
      rotation={[0, 0.42, 0]}
      onPointerEnter={interactiveEnabled ? handlePointerEnter : undefined}
      onPointerLeave={interactiveEnabled ? handlePointerLeave : undefined}
      onClick={interactiveEnabled || notesInteractive ? handleClick : undefined}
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
        Projects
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
      {PROJECT_NOTES.map((note) => (
          <group
            key={note.id}
            position={note.position}
            rotation={[0, 0, note.rotation]}
            ref={(group) => {
              noteRefs.current[note.id] = group;
            }}
          >
            <mesh
              position={[0, 0, paperZ]}
              visible={activeNoteId !== note.id}
              ref={(paper) => { paperRefs.current[note.id] = paper; }}
            >
              <boxGeometry args={[paperWidth, paperHeight, paperDepth]} />
              <meshStandardMaterial
                onBeforeCompile={softenBoardPointLighting}
                color={note.color}
                emissive={notesInteractive ? billboard.noteEmissiveActive : billboard.noteEmissiveIdle}
                emissiveIntensity={notesInteractive ? 0.12 : 0.04}
                roughness={1}
                flatShading
              />
            </mesh>
            <mesh position={[0.005, 0.11, 0.013]}>
              <sphereGeometry args={[0.017, 6, 6]} />
              <meshStandardMaterial color={billboard.notePin} roughness={0.42} flatShading />
            </mesh>
              <Html
                transform
                position={[0, -0.01, 0.015]}
                distanceFactor={1.2}
                zIndexRange={[2, 0]}
                pointerEvents="none"
                ref={(preview) => { previewRefs.current[note.id] = preview; }}
                style={{
                  opacity: hideThumbnails ? 0 : 1,
                  visibility: activeNoteId === note.id ? 'hidden' : undefined,
                }}
              >
              <div className="note-preview" aria-hidden>
                <Image
                  src={note.imageSrc}
                  alt=""
                  width={130}
                  height={94}
                  sizes="65px"
                  quality={95}
                />
              </div>
            </Html>
            {notesInteractive && (
              <SceneObjectButton
                id={note.id}
                label={note.title}
                position={[0, 0, paperZ]}
                enabled={!activeNoteId}
                focusStyle="note"
                showFocus={showKeyboardFocus}
                onActivate={() => onNoteClick(note.id)}
                onRegister={onNoteControlRegister}
              />
            )}
            {notesInteractive && !activeNoteId && (
              <mesh
                position={[0, 0, 0.03]}
                onPointerMove={(event) => {
                  event.stopPropagation();
                  startNoteHover(note.id);
                }}
                onPointerLeave={() => endNoteHover(note.id)}
                onClick={(event) => {
                  event.stopPropagation();
                  if (event.delta > LANDMARK_CLICK_SLOP) return;
                  onNoteClick(note.id);
                }}
              >
                <boxGeometry args={[0.46, 0.36, 0.08]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            )}
          </group>
        ))}
    </group>
  );
});
