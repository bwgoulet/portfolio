"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ErrorInfo,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type ReactNode,
} from "react";
import type { Group } from "three";
import { PerspectiveCamera, Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Billboard, type BillboardNoteOrigin, type BillboardNotesHandle } from "./Billboard";
import { Cabin } from "./Cabin";
import { CameraRig } from "./CameraRig";
import { LightingAtmosphere } from "./LightingAtmosphere";
import { LowPolyEnvironment } from "./LowPolyEnvironment";
import { InteractionState, InteractiveTarget } from "./types";
import { CABIN_INTERIOR_ARTWORKS, GALLERY_PHOTOS } from "./cabinAssets";
import { PROJECT_NOTES, PROJECT_NOTE_RECORD } from "./projectNotes";
import { ProjectSheet } from "./ProjectSheet";
import { EXPERIENCE_ENTRIES, EXPERIENCE_RECORD } from "./experienceData";
import { ExperienceRoleSheet } from "./ExperienceRoleSheet";
import type { ExperiencePatchOrigin, ExperiencePatchesHandle } from "./experiencePatch";
import { STATE_STORIES } from "./stateEntries";
import { StateDetailCard } from "./StateDetailCard";
import {
  CAMERA_PRESETS,
  FocusTarget,
  SCENE_QUALITY_PRESETS,
  type SceneQualityTier,
} from "@/config/sceneConfig";
import { IntroductionLandmark } from "./IntroductionLandmark";
import { IntroductionSpread } from "./IntroductionSpread";
import { INTRODUCTION_CONTACT } from "./introductionData";
import type { IntroductionHandle, IntroductionOrigin } from "./introductionPresentation";

const loadCabinInterior = () => import("./CabinInterior");
const CabinInterior = dynamic(
  () => loadCabinInterior().then((module) => module.CabinInterior),
  { ssr: false },
);

type DartHit = {
  x: number;
  y: number;
  points: number;
  label: string;
};

type DartReticle = {
  x: number;
  y: number;
};

const DARTBOARD_SECTORS = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const;

const DARTS_PER_ROUND = 3;
const SCENE_LOAD_TIMEOUT_MS = 20_000;

type SceneBundle = "overview" | "cabin";

class SceneErrorBoundary extends Component<
  {
    children: ReactNode;
    onError: (error: Error) => void;
  },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Scene bundle failed to render", error, info);
    this.props.onError(error);
  }

  render() {
    return this.state.error ? null : this.props.children;
  }
}

function SceneReadyReporter({ onReady }: { onReady: () => void }) {
  const hasReportedRef = useRef(false);

  useFrame(() => {
    if (hasReportedRef.current) return;
    hasReportedRef.current = true;
    onReady();
  });

  return null;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const randomPointInCircle = (maxRadius: number): DartReticle => {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random()) * maxRadius;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  };
};

const scoreDartThrow = (normalizedX: number, normalizedY: number) => {
  const x = clamp(normalizedX, -1, 1);
  const y = clamp(normalizedY, -1, 1);
  const radius = Math.sqrt(x * x + y * y);

  if (radius > 1) {
    return { points: 0, label: "Miss" };
  }

  if (radius <= 0.06) {
    return { points: 50, label: "Bullseye (50)" };
  }

  if (radius <= 0.12) {
    return { points: 25, label: "Outer Bull (25)" };
  }

  const angleRadians = Math.atan2(y, x);
  const normalizedAngle =
    (Math.PI / 2 - angleRadians + Math.PI * 2) % (Math.PI * 2);
  const sectorIndex =
    Math.floor(normalizedAngle / (Math.PI / 10)) % DARTBOARD_SECTORS.length;
  const baseValue = DARTBOARD_SECTORS[sectorIndex];

  if (radius >= 0.75 && radius <= 0.84) {
    return { points: baseValue * 2, label: `Double ${baseValue}` };
  }

  if (radius >= 0.45 && radius <= 0.53) {
    return { points: baseValue * 3, label: `Triple ${baseValue}` };
  }

  return { points: baseValue, label: `Single ${baseValue}` };
};

const SHOW_FREE_MODE = false;

const FREE_MODE_VIEW_PRESETS: Record<
  "overview" | "cabinInterior",
  { position: [number, number, number]; lookAt: [number, number, number] }
> = {
  overview: {
    position: [-10.2, 9.2, 14.3],
    lookAt: [0.25, 1.75, -2.9],
  },
  cabinInterior: {
    position: [4.9, 4.3, 2.4],
    lookAt: [4.35, 2.2, -1.45],
  },
};

function FreeModeCameraPositioner({
  enabled,
  focusTarget,
}: {
  enabled: boolean;
  focusTarget: FocusTarget;
}) {
  const camera = useThree((state) => state.camera);
  const wasEnabledRef = useRef(false);

  useEffect(() => {
    if (
      enabled &&
      !wasEnabledRef.current &&
      (focusTarget === "overview" || focusTarget === "cabinInterior")
    ) {
      const preset = FREE_MODE_VIEW_PRESETS[focusTarget];
      camera.position.set(...preset.position);
      camera.lookAt(...preset.lookAt);
      camera.updateProjectionMatrix();
    }

    if (
      !enabled &&
      wasEnabledRef.current &&
      (focusTarget === "overview" || focusTarget === "cabinInterior")
    ) {
      const preset = CAMERA_PRESETS[focusTarget];
      camera.position.set(...preset.position);
      camera.lookAt(...preset.lookAt);
      if (camera instanceof PerspectiveCamera) {
        camera.fov = preset.fov;
      }
      camera.updateProjectionMatrix();
    }

    wasEnabledRef.current = enabled;
  }, [camera, enabled, focusTarget]);

  return null;
}

function FreeModeKeyboardPan({
  enabled,
  controlsRef,
}: {
  enabled: boolean;
  controlsRef: RefObject<OrbitControlsImpl | null>;
}) {
  const pressedKeysRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    ascend: false,
    descend: false,
  });

  useEffect(() => {
    if (!enabled) {
      pressedKeysRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        ascend: false,
        descend: false,
      };
      return;
    }

    const updateKeyState = (event: KeyboardEvent, isPressed: boolean) => {
      const eventTarget = event.target;
      if (
        eventTarget instanceof HTMLElement &&
        (eventTarget.tagName === "INPUT" ||
          eventTarget.tagName === "TEXTAREA" ||
          eventTarget.tagName === "SELECT")
      ) {
        return;
      }

      if (event.code === "KeyA") {
        pressedKeysRef.current.left = isPressed;
        event.preventDefault();
      } else if (event.code === "KeyD") {
        pressedKeysRef.current.right = isPressed;
        event.preventDefault();
      } else if (event.code === "KeyW") {
        pressedKeysRef.current.up = isPressed;
        event.preventDefault();
      } else if (event.code === "KeyS") {
        pressedKeysRef.current.down = isPressed;
        event.preventDefault();
      } else if (event.code === "Space") {
        pressedKeysRef.current.ascend = isPressed;
        event.preventDefault();
      } else if (event.key === "Shift") {
        pressedKeysRef.current.descend = isPressed;
        event.preventDefault();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => updateKeyState(event, true);
    const onKeyUp = (event: KeyboardEvent) => updateKeyState(event, false);
    const clearKeys = () => {
      pressedKeysRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        ascend: false,
        descend: false,
      };
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      clearKeys();
    };
  }, [enabled]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const { left, right, up, down, ascend, descend } =
      pressedKeysRef.current;
    if (!left && !right && !up && !down && !ascend && !descend) return;

    const camera = controls.object;
    const moveSpeedPerSecond = 7;
    const step = moveSpeedPerSecond * delta;
    const moveDirection = new Vector3(
      (right ? 1 : 0) - (left ? 1 : 0),
      (ascend ? 1 : 0) - (descend ? 1 : 0),
      (up ? 1 : 0) - (down ? 1 : 0),
    );
    if (moveDirection.lengthSq() === 0) return;
    moveDirection.normalize();

    const forward = new Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > 0) {
      forward.normalize();
    }

    const rightVector = new Vector3()
      .crossVectors(forward, camera.up)
      .normalize();
    const panOffset = rightVector
      .multiplyScalar(moveDirection.x)
      .add(forward.multiplyScalar(moveDirection.z))
      .add(new Vector3(0, moveDirection.y, 0))
      .multiplyScalar(step);

    camera.position.add(panOffset);
    controls.target.add(panOffset);
    controls.update();
  });

  return null;
}

type AdventureSceneProps = {
  onExperienceReady?: () => void;
  onSimpleVersionRequested?: () => void;
  onExperienceFailure?: (reason: string) => void;
};

export function AdventureScene({
  onExperienceReady,
  onSimpleVersionRequested,
  onExperienceFailure,
}: AdventureSceneProps = {}) {
  const billboardRef = useRef<Group>(null);
  const billboardNotesRef = useRef<BillboardNotesHandle>(null);
  const projectsTriggerRef = useRef<HTMLButtonElement>(null);
  const projectControlsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const cabinRef = useRef<Group>(null);
  const tabletsRef = useRef<Group>(null);
  const experiencePatchesRef = useRef<ExperiencePatchesHandle>(null);
  const experienceTriggerRef = useRef<HTMLButtonElement>(null);
  const experienceControlsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const introductionRef = useRef<Group>(null);
  const introductionHandleRef = useRef<IntroductionHandle>(null);
  const introductionTriggerRef = useRef<HTMLButtonElement>(null);
  const readIntroductionRef = useRef<HTMLButtonElement>(null);
  const resumeTriggerRef = useRef<HTMLButtonElement>(null);
  const chasing50SignRef = useRef<Group>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLElement | SVGElement | null>(null);
  const noteTitleId = useId();
  const experienceTitleId = useId();
  const stateTitleId = useId();

  const [interactionState, setInteractionState] =
    useState<InteractionState>("idleOverview");
  const [focusTarget, setFocusTarget] = useState<FocusTarget>("overview");
  const [projectSelection, setProjectSelection] = useState<{
    id: string;
    origin: BillboardNoteOrigin | null;
    closing: boolean;
  } | null>(null);
  const [experienceSelection, setExperienceSelection] = useState<{
    id: string;
    origin: ExperiencePatchOrigin | null;
    closing: boolean;
  } | null>(null);
  const [selectedGalleryPhotoId, setSelectedGalleryPhotoId] = useState<
    string | null
  >(null);
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [introductionDialog, setIntroductionDialog] = useState<
    { kind: "introduction"; origin: IntroductionOrigin | null } | { kind: "resume" } | null
  >(null);
  const [isIntroductionCloseupHovered, setIsIntroductionCloseupHovered] =
    useState(false);
  const [isKeyCardHovered, setIsKeyCardHovered] = useState(false);
  const [isKeyCardFocused, setIsKeyCardFocused] = useState(false);
  const [isChasing50DialogOpen, setIsChasing50DialogOpen] = useState(false);
  const [isChasing50CloseupHovered, setIsChasing50CloseupHovered] =
    useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const qualityTier: SceneQualityTier = "high";
  const quality = SCENE_QUALITY_PRESETS[qualityTier];
  const [isCabinInteriorRevealed, setIsCabinInteriorRevealed] = useState(false);
  const [isCabinCameraTransitionComplete, setIsCabinCameraTransitionComplete] =
    useState(false);
  const [isCabinDoorOpen, setIsCabinDoorOpen] = useState(false);
  const [cabinTransitionFadeState, setCabinTransitionFadeState] = useState<
    "idle" | "fade-out" | "black" | "fade-in"
  >("idle");
  const [isCabinFadePending, setIsCabinFadePending] = useState(false);
  const [isCabinExitTransitionPending, setIsCabinExitTransitionPending] =
    useState(false);
  const [isFreeModeEnabled, setIsFreeModeEnabled] = useState(false);
  const [dartScore, setDartScore] = useState(0);
  const [dartThrowsLeft, setDartThrowsLeft] = useState(DARTS_PER_ROUND);
  const [dartRound, setDartRound] = useState(1);
  const [lastDartHit, setLastDartHit] = useState<DartHit | null>(null);
  const [dartReticle, setDartReticle] = useState<DartReticle>({ x: 0, y: 0 });
  const dartReticleRef = useRef<DartReticle>({ x: 0, y: 0 });
  const dartAimTargetRef = useRef<DartReticle>({ x: 0, y: 0 });
  const dartAimActivityRef = useRef(0);
  const lastAimSampleRef = useRef<{ x: number; y: number; at: number } | null>(
    null,
  );
  const freeModeControlsRef = useRef<OrbitControlsImpl>(null);
  const cabinFadeTimerRef = useRef<number | null>(null);
  const cabinExitTimerRef = useRef<number | null>(null);
  const cabinRevealFrameRef = useRef<number | null>(null);
  const cabinProgressBaselineRef = useRef({ loaded: 0, total: 0 });
  const [isCabinBundleReady, setIsCabinBundleReady] = useState(false);
  const {
    active: isSceneLoaderActive,
    loaded: sceneAssetsLoaded,
    total: sceneAssetsTotal,
    progress: sceneAssetProgress,
    errors: sceneAssetErrors,
  } = useProgress();
  const isCabinInteriorTarget =
    focusTarget === "cabinInterior" || focusTarget === "cabinDartboard";
  const isCabinInteriorLoading =
    isCabinInteriorTarget &&
    !isCabinInteriorRevealed &&
    (isCabinFadePending ||
      !isCabinCameraTransitionComplete ||
      !isCabinBundleReady ||
      isSceneLoaderActive);
  const shouldShowCabinLoadingSpinner =
    isCabinInteriorLoading && cabinTransitionFadeState === "black";

  const [isInitialSceneReady, setIsInitialSceneReady] = useState(false);
  const [failedBundle, setFailedBundle] = useState<SceneBundle | null>(null);
  const [timedOutBundle, setTimedOutBundle] = useState<SceneBundle | null>(null);
  const canvasVisibilityStyle: CSSProperties | undefined = isInitialSceneReady
    ? undefined
    : { opacity: 0, pointerEvents: "none" };
  const shouldShowInitialLoadingOverlay = !isInitialSceneReady;
  const shouldShowLoadingOverlay =
    shouldShowInitialLoadingOverlay || shouldShowCabinLoadingSpinner;
  const activeLoadingBundle: SceneBundle | null = shouldShowInitialLoadingOverlay
    ? "overview"
    : shouldShowCabinLoadingSpinner
    ? "cabin"
    : null;
  const cabinAssetsLoaded = Math.max(
    0,
    sceneAssetsLoaded - cabinProgressBaselineRef.current.loaded
  );
  const cabinAssetsTotal = Math.max(
    0,
    sceneAssetsTotal - cabinProgressBaselineRef.current.total
  );
  const loadingPercent = Math.round(
    activeLoadingBundle === "overview"
      ? isInitialSceneReady
        ? 100
        : sceneAssetProgress
      : isCabinBundleReady
      ? 100
      : cabinAssetsTotal > 0
      ? (cabinAssetsLoaded / cabinAssetsTotal) * 100
      : 0
  );

  const scheduleCabinFadeReset = useCallback((durationMs: number) => {
    if (cabinFadeTimerRef.current !== null) {
      window.clearTimeout(cabinFadeTimerRef.current);
    }
    cabinFadeTimerRef.current = window.setTimeout(() => {
      setCabinTransitionFadeState("idle");
      cabinFadeTimerRef.current = null;
    }, durationMs);
  }, []);

  const isTransitioning = interactionState === "transitioning";
  const isDetailDialogOpen =
    projectSelection !== null ||
    experienceSelection !== null ||
    selectedGalleryPhotoId !== null ||
    selectedStateId !== null ||
    introductionDialog !== null ||
    isChasing50DialogOpen;
  const isOverviewState =
    interactionState === "idleOverview" ||
    interactionState === "hoverBillboard" ||
    interactionState === "hoverCabin" ||
    interactionState === "hoverTablets" ||
    interactionState === "hoverIntroduction" ||
    interactionState === "hoverChasing50";
  const canApproachLandmark = isOverviewState && !isFreeModeEnabled && !isDetailDialogOpen;
  const canUseIntroductionActions = interactionState === "introductionCloseup" && !isFreeModeEnabled && !isDetailDialogOpen;
  const canToggleFreeMode =
    !isDetailDialogOpen &&
    !isTransitioning &&
    !isCabinExitTransitionPending &&
    (focusTarget === "overview" || focusTarget === "cabinInterior");
  const canDismissViaBackgroundClick =
    interactionState === "billboardCloseup" ||
    interactionState === "tabletsCloseup" ||
    interactionState === "introductionCloseup" ||
    interactionState === "chasing50Closeup" ||
    interactionState === "dartboardCloseup";
  const canDismissSceneSelection =
    canDismissViaBackgroundClick && !isDetailDialogOpen && !isTransitioning;

  const selectedNote = projectSelection ? PROJECT_NOTE_RECORD[projectSelection.id] : null;
  const selectedExperience = experienceSelection ? EXPERIENCE_RECORD[experienceSelection.id] : null;
  const selectedGalleryPhoto = selectedGalleryPhotoId
    ? ([...GALLERY_PHOTOS, ...CABIN_INTERIOR_ARTWORKS].find(
        (photo) => photo.id === selectedGalleryPhotoId,
      ) ?? null)
    : null;
  const selectedState = selectedStateId ? STATE_STORIES[selectedStateId] : null;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!activeLoadingBundle || failedBundle || timedOutBundle) return;
    const timeout = window.setTimeout(
      () => setTimedOutBundle(activeLoadingBundle),
      SCENE_LOAD_TIMEOUT_MS
    );
    return () => window.clearTimeout(timeout);
  }, [activeLoadingBundle, failedBundle, timedOutBundle]);

  useEffect(() => {
    if (isInitialSceneReady) onExperienceReady?.();
  }, [isInitialSceneReady, onExperienceReady]);

  useEffect(() => {
    if (sceneAssetErrors.length >= 3) {
      onExperienceFailure?.("Several 3D assets failed to load.");
    }
  }, [onExperienceFailure, sceneAssetErrors]);

  const selectProject = useCallback((noteId: string) => {
    if (projectSelection || interactionState !== "billboardCloseup") return;
    const origin = billboardNotesRef.current?.capture(noteId) ?? null;
    lastTriggerRef.current = projectControlsRef.current[noteId] ?? projectsTriggerRef.current;
    setProjectSelection((current) => current ?? { id: noteId, origin, closing: false });
  }, [interactionState, projectSelection]);

  const closeNoteDetail = useCallback(() => {
    setProjectSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
  }, []);

  const dismissProject = useCallback(() => {
    setProjectSelection((current) => current?.closing ? null : current);
  }, []);

  const selectExperience = useCallback((entryId: string) => {
    if (experienceSelection || interactionState !== "tabletsCloseup") return;
    const origin = experiencePatchesRef.current?.capture(entryId) ?? null;
    lastTriggerRef.current = experienceControlsRef.current[entryId] ?? experienceTriggerRef.current;
    setExperienceSelection((current) => current ?? { id: entryId, origin, closing: false });
  }, [experienceSelection, interactionState]);

  const closeExperienceDetail = useCallback(() => {
    setExperienceSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
  }, []);

  const dismissExperience = useCallback(() => {
    setExperienceSelection((current) => current?.closing ? null : current);
  }, []);

  const openIntroduction = useCallback(() => {
    if (!canUseIntroductionActions) return;
    const origin = introductionHandleRef.current?.capture() ?? null;
    lastTriggerRef.current = readIntroductionRef.current;
    setIsKeyCardHovered(false);
    setIsKeyCardFocused(false);
    setIntroductionDialog((current) => current ?? { kind: "introduction", origin });
  }, [canUseIntroductionActions]);

  const openResume = useCallback(() => {
    if (!canUseIntroductionActions) return;
    lastTriggerRef.current = resumeTriggerRef.current;
    setIsKeyCardHovered(false);
    setIsKeyCardFocused(false);
    setIntroductionDialog((current) => current ?? { kind: "resume" });
  }, [canUseIntroductionActions]);

  const closeIntroductionDialog = useCallback(() => {
    setIntroductionDialog(null);
  }, []);

  const closeGalleryDetail = useCallback(() => {
    setSelectedGalleryPhotoId(null);
  }, []);

  const closeChasing50Dialog = useCallback(() => {
    setIsChasing50DialogOpen(false);
  }, []);

  const resetDartsRound = useCallback(() => {
    setDartScore(0);
    setDartThrowsLeft(DARTS_PER_ROUND);
    setLastDartHit(null);
  }, []);

  const startNewDartsRound = useCallback(() => {
    setDartRound((currentRound) => currentRound + 1);
    resetDartsRound();
  }, [resetDartsRound]);

  const registerDartThrow = useCallback(
    (normalizedX: number, normalizedY: number) => {
      if (dartThrowsLeft <= 0) return;
      const spread = 0.06;
      const inaccurateX = normalizedX + (Math.random() - 0.5) * spread;
      const inaccurateY = normalizedY + (Math.random() - 0.5) * spread;
      const result = scoreDartThrow(inaccurateX, inaccurateY);
      const markerX = clamp(inaccurateX, -1, 1);
      const markerY = clamp(inaccurateY, -1, 1);

      setDartScore((currentScore) => currentScore + result.points);
      setDartThrowsLeft((remainingThrows) => Math.max(remainingThrows - 1, 0));
      setLastDartHit({
        x: markerX,
        y: markerY,
        points: result.points,
        label: result.label,
      });
    },
    [dartThrowsLeft],
  );

  const handleDartboardThrow = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const board = event.currentTarget;
      const rect = board.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      dartAimTargetRef.current = {
        x: clamp((event.clientX - centerX) / (rect.width / 2), -1, 1),
        y: clamp((centerY - event.clientY) / (rect.height / 2), -1, 1),
      };
      registerDartThrow(dartReticle.x, dartReticle.y);
    },
    [dartReticle.x, dartReticle.y, registerDartThrow],
  );

  const handleDartboardKeyboardThrow = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      registerDartThrow(dartReticle.x, dartReticle.y);
    },
    [dartReticle.x, dartReticle.y, registerDartThrow],
  );

  const handleDartboardAimMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const board = event.currentTarget;
      const rect = board.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const intendedX = (event.clientX - centerX) / (rect.width / 2);
      const intendedY = (centerY - event.clientY) / (rect.height / 2);
      const nextAimTarget = {
        x: clamp(intendedX, -1, 1),
        y: clamp(intendedY, -1, 1),
      };
      const now = performance.now();
      const previousSample = lastAimSampleRef.current;
      if (previousSample) {
        const deltaX = nextAimTarget.x - previousSample.x;
        const deltaY = nextAimTarget.y - previousSample.y;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        const deltaMs = Math.max(now - previousSample.at, 16);
        const speedPerMs = distance / deltaMs;
        const normalizedActivity = clamp(speedPerMs * 22, 0, 1);
        dartAimActivityRef.current =
          dartAimActivityRef.current * 0.72 + normalizedActivity * 0.28;
      }

      dartAimTargetRef.current = {
        x: nextAimTarget.x,
        y: nextAimTarget.y,
      };
      lastAimSampleRef.current = { ...nextAimTarget, at: now };
    },
    [],
  );

  useEffect(() => {
    dartReticleRef.current = dartReticle;
  }, [dartReticle]);

  useEffect(() => {
    if (interactionState !== "dartboardCloseup") return;

    dartAimTargetRef.current = { x: 0, y: 0 };
    dartReticleRef.current = { x: 0, y: 0 };
    dartAimActivityRef.current = 0;
    lastAimSampleRef.current = null;
    setDartReticle({ x: 0, y: 0 });

    const reticlePosition = { x: 0, y: 0 };
    const jitterOffset = { x: 0, y: 0 };
    let jitterTarget = randomPointInCircle(0.12);
    let nextJitterChangeAt = performance.now() + 180 + Math.random() * 180;
    let animationFrameId = 0;

    const updateReticle = (timestamp: number) => {
      dartAimActivityRef.current *= 0.94;
      const movementActivity = clamp(dartAimActivityRef.current, 0, 1);
      const jitterRadius = 0.08 + movementActivity * 0.3;

      if (timestamp >= nextJitterChangeAt) {
        jitterTarget = randomPointInCircle(jitterRadius);
        nextJitterChangeAt =
          timestamp +
          (180 - movementActivity * 110) +
          Math.random() * (180 - movementActivity * 110);
      }

      const jitterAttraction = 0.08 + movementActivity * 0.16;
      jitterOffset.x += (jitterTarget.x - jitterOffset.x) * jitterAttraction;
      jitterOffset.y += (jitterTarget.y - jitterOffset.y) * jitterAttraction;

      const aimTarget = dartAimTargetRef.current;
      const wobbleStrength = 0.008 + movementActivity * 0.02;
      const wobbleX = Math.sin(timestamp * 0.011) * wobbleStrength;
      const wobbleY = Math.cos(timestamp * 0.009) * wobbleStrength;
      const targetX = aimTarget.x + jitterOffset.x + wobbleX;
      const targetY = aimTarget.y + jitterOffset.y + wobbleY;

      const reticleAttraction = 0.16;
      reticlePosition.x += (targetX - reticlePosition.x) * reticleAttraction;
      reticlePosition.y += (targetY - reticlePosition.y) * reticleAttraction;

      const nextX = reticlePosition.x;
      const nextY = reticlePosition.y;
      const radius = Math.sqrt(nextX * nextX + nextY * nextY);
      if (radius > 0.94) {
        reticlePosition.x = (nextX / radius) * 0.94;
        reticlePosition.y = (nextY / radius) * 0.94;
      } else {
        reticlePosition.x = nextX;
        reticlePosition.y = nextY;
      }

      setDartReticle({ x: reticlePosition.x, y: reticlePosition.y });
      animationFrameId = window.requestAnimationFrame(updateReticle);
    };

    animationFrameId = window.requestAnimationFrame(updateReticle);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [interactionState]);

  useEffect(() => {
    if (!isDetailDialogOpen || !modalRef.current) return;
    const dialog = modalRef.current;
    const focusableSelectors = [
      "button:not([disabled])",
      "[href]",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      '[tabindex]:not([tabindex="-1"])',
    ].join(",");
    const focusableNodes = Array.from(
      dialog.querySelectorAll<HTMLElement>(focusableSelectors),
    );
    const firstFocusable = focusableNodes[0] ?? dialog;
    const lastFocusable = focusableNodes[focusableNodes.length - 1] ?? dialog;
    firstFocusable.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      if (focusableNodes.length < 2) {
        event.preventDefault();
        firstFocusable.focus();
        return;
      }
      if (event.shiftKey && document.activeElement === firstFocusable) {
        event.preventDefault();
        lastFocusable.focus();
      } else if (!event.shiftKey && document.activeElement === lastFocusable) {
        event.preventDefault();
        firstFocusable.focus();
      }
    };

    dialog.addEventListener("keydown", onKeyDown);
    return () => {
      dialog.removeEventListener("keydown", onKeyDown);
    };
  }, [isDetailDialogOpen]);

  useEffect(() => {
    if (isDetailDialogOpen) return;
    lastTriggerRef.current?.focus();
  }, [isDetailDialogOpen]);

  useEffect(() => {
    if (interactionState === "billboardCloseup" && document.activeElement === projectsTriggerRef.current) {
      projectControlsRef.current[PROJECT_NOTES[0].id]?.focus({ preventScroll: true });
    }
    if (interactionState === "tabletsCloseup" && document.activeElement === experienceTriggerRef.current) {
      experienceControlsRef.current[EXPERIENCE_ENTRIES[0].id]?.focus({ preventScroll: true });
    }
    if (interactionState === "introductionCloseup" && document.activeElement === introductionTriggerRef.current) {
      readIntroductionRef.current?.focus({ preventScroll: true });
    }
  }, [interactionState]);

  const preloadCabin = useCallback(() => {
    void loadCabinInterior()
      .then((module) => module.preloadCabinInteriorAssets())
      .catch(() => {
        // The scene error boundary reports failures if the cabin is opened.
      });
  }, []);

  const updateHover = useCallback(
    (target: InteractiveTarget, hovered: boolean) => {
      if (target === "cabin" && hovered) preloadCabin();
      setInteractionState((currentState) => {
        const isCurrentOverviewState =
          currentState === "idleOverview" ||
          currentState === "hoverBillboard" ||
          currentState === "hoverCabin" ||
          currentState === "hoverTablets" ||
          currentState === "hoverIntroduction" ||
          currentState === "hoverChasing50";

        if (!isCurrentOverviewState) return currentState;
        if (!hovered) return "idleOverview";

        return target === "billboard"
          ? "hoverBillboard"
          : target === "cabin"
            ? "hoverCabin"
            : target === "tablets"
              ? "hoverTablets"
              : target === "introduction"
                ? "hoverIntroduction"
                : "hoverChasing50";
      });
    },
    [preloadCabin],
  );

  const handleFocusClick = useCallback(
    (target: InteractiveTarget) => {
      if (!isOverviewState || isTransitioning) return;

      document.body.style.cursor = "auto";
      setIsFreeModeEnabled(false);
      setInteractionState("transitioning");
      setFocusTarget(target === "cabin" ? "cabinInterior" : target);
      setIsCabinInteriorRevealed(false);
      setIsCabinCameraTransitionComplete(false);
      setIsCabinDoorOpen(target === "cabin");
      setProjectSelection(null);
      setExperienceSelection(null);
      setSelectedGalleryPhotoId(null);
      setIntroductionDialog(null);
      setIsChasing50DialogOpen(false);

      if (target === "cabin") {
        cabinProgressBaselineRef.current = {
          loaded: sceneAssetsLoaded,
          total: sceneAssetsTotal,
        };
        setIsCabinBundleReady(false);
        setFailedBundle(null);
        setTimedOutBundle(null);
        if (reducedMotion) {
          setCabinTransitionFadeState("idle");
          setIsCabinFadePending(false);
          setIsCabinCameraTransitionComplete(true);
        } else {
          setCabinTransitionFadeState("idle");
          setIsCabinFadePending(true);
        }
      } else {
        setCabinTransitionFadeState("idle");
        setIsCabinFadePending(false);
      }
    },
    [
      isOverviewState,
      isTransitioning,
      reducedMotion,
      sceneAssetsLoaded,
      sceneAssetsTotal,
    ]
  );

  const handleDartboardSelect = useCallback(() => {
    if (
      interactionState !== "cabinCloseup" ||
      isTransitioning ||
      isFreeModeEnabled
    )
      return;
    setInteractionState("transitioning");
    setFocusTarget("cabinDartboard");
    setSelectedGalleryPhotoId(null);
  }, [interactionState, isFreeModeEnabled, isTransitioning]);

  const canUseChasing50Sign =
    !isFreeModeEnabled && (isOverviewState || interactionState === "chasing50Closeup");

  const handleChasing50SignClick = useCallback(() => {
    if (!canUseChasing50Sign) return;
    if (interactionState === "chasing50Closeup") {
      setIsChasing50DialogOpen(true);
      return;
    }
    handleFocusClick("chasing50");
  }, [canUseChasing50Sign, handleFocusClick, interactionState]);

  useEffect(
    () => () => {
      if (cabinFadeTimerRef.current !== null) {
        window.clearTimeout(cabinFadeTimerRef.current);
      }
      if (cabinExitTimerRef.current !== null) {
        window.clearTimeout(cabinExitTimerRef.current);
      }
      if (cabinRevealFrameRef.current !== null) {
        window.cancelAnimationFrame(cabinRevealFrameRef.current);
      }
      document.body.style.cursor = "auto";
    },
    [],
  );

  useEffect(() => {
    if (interactionState !== "introductionCloseup") {
      setIsIntroductionCloseupHovered(false);
      setIsKeyCardHovered(false);
      setIsKeyCardFocused(false);
    }
  }, [interactionState]);

  useEffect(() => {
    if (interactionState !== "chasing50Closeup") {
      setIsChasing50CloseupHovered(false);
    }
  }, [interactionState]);

  const detailCardStateClass = (isClosing: boolean) =>
    reducedMotion ? "motion-reduced" : isClosing ? "anim-exit" : "anim-enter";

  const beginOverviewTransition = useCallback(() => {
    setIsFreeModeEnabled(false);
    setIsCabinDoorOpen(false);
    setIsCabinInteriorRevealed(false);
    setIsCabinCameraTransitionComplete(false);
    setFocusTarget("overview");
    setInteractionState("transitioning");
    setProjectSelection(null);
    setExperienceSelection(null);
    setSelectedGalleryPhotoId(null);
    setIntroductionDialog(null);
    setIsChasing50DialogOpen(false);
  }, []);

  const handleBackNavigation = useCallback(() => {
    // A project detail is a nested view of the billboard. Close it before
    // navigating away from the billboard itself so each back press moves up
    // exactly one level.
    if (projectSelection) {
      closeNoteDetail();
      return;
    }
    if (experienceSelection) {
      closeExperienceDetail();
      return;
    }
    if (introductionDialog) {
      closeIntroductionDialog();
      return;
    }

    if (focusTarget === "cabinDartboard") {
      setIsFreeModeEnabled(false);
      setInteractionState("transitioning");
      setFocusTarget("cabinInterior");
      setSelectedGalleryPhotoId(null);
      return;
    }

    const exitingCabin = focusTarget === "cabinInterior";
    if (exitingCabin && !reducedMotion) {
      if (isCabinExitTransitionPending) return;
      setIsCabinExitTransitionPending(true);
      setCabinTransitionFadeState("fade-out");
      if (cabinExitTimerRef.current !== null) {
        window.clearTimeout(cabinExitTimerRef.current);
      }
      cabinExitTimerRef.current = window.setTimeout(() => {
        setCabinTransitionFadeState("black");
        setIsCabinExitTransitionPending(false);
        beginOverviewTransition();
        cabinExitTimerRef.current = null;
      }, 240);
      return;
    }
    setCabinTransitionFadeState("idle");
    beginOverviewTransition();
  }, [
    beginOverviewTransition,
    closeExperienceDetail,
    closeIntroductionDialog,
    closeNoteDetail,
    experienceSelection,
    focusTarget,
    introductionDialog,
    isCabinExitTransitionPending,
    reducedMotion,
    projectSelection,
  ]);

  const handleSceneBackgroundDismiss = useCallback(() => {
    if (!canDismissSceneSelection || isCabinExitTransitionPending) return;
    handleBackNavigation();
  }, [
    canDismissSceneSelection,
    handleBackNavigation,
    isCabinExitTransitionPending,
  ]);

  useEffect(() => {
    if (!canDismissSceneSelection || isCabinExitTransitionPending) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      if (
        target.closest(".scene-canvas-shell") ||
        target.closest(".scene-project-notes") ||
        target.closest(".scene-experience-patches") ||
        target.closest(".scene-introduction-actions") ||
        target.closest(".scene-back") ||
        target.closest(".scene-free-mode") ||
        target.closest(".note-detail")
      ) {
        return;
      }

      handleBackNavigation();
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [
    canDismissSceneSelection,
    handleBackNavigation,
    isCabinExitTransitionPending,
  ]);

  useEffect(() => {
    if (!isCabinInteriorTarget || isCabinInteriorRevealed) return;
    if (!isCabinCameraTransitionComplete || !isCabinBundleReady) return;

    // Keep the blackout fully opaque while swapping the exterior cabin for the
    // interior. Waiting two frames gives React Three Fiber a complete render of
    // the newly-visible room before the DOM overlay begins to fade away.
    setIsCabinInteriorRevealed(true);
    setInteractionState("cabinCloseup");
    if (!reducedMotion) {
      setCabinTransitionFadeState("black");
      cabinRevealFrameRef.current = window.requestAnimationFrame(() => {
        cabinRevealFrameRef.current = window.requestAnimationFrame(() => {
          setCabinTransitionFadeState("fade-in");
          scheduleCabinFadeReset(320);
          cabinRevealFrameRef.current = null;
        });
      });
    } else {
      setCabinTransitionFadeState("idle");
    }
  }, [
    isCabinCameraTransitionComplete,
    isCabinInteriorRevealed,
    isCabinInteriorTarget,
    isCabinBundleReady,
    reducedMotion,
    scheduleCabinFadeReset,
  ]);

  return (
    <main>
      <div
        className={`scene-stage ${
          isDetailDialogOpen ? "scene-stage--locked" : ""
        }`}
        aria-hidden={isDetailDialogOpen}
      >
        {cabinTransitionFadeState !== "idle" && (
          <div
            className={`cabin-transition-fade cabin-transition-fade--${cabinTransitionFadeState}`}
            aria-hidden="true"
          />
        )}
        {shouldShowLoadingOverlay && (
          <div
            className={`scene-loading-overlay ${
              shouldShowInitialLoadingOverlay
                ? "scene-loading-overlay--solid"
                : ""
            }`.trim()}
            role="status"
            aria-live="polite"
          >
            <div className="scene-loading-card">
              <p className="scene-loading-label">
                {activeLoadingBundle === "cabin"
                  ? "Opening the cabin"
                  : "Preparing the trail"}
              </p>
              {failedBundle || timedOutBundle ? (
                <>
                  <p className="scene-loading-status" role="alert">
                    {failedBundle
                      ? "We couldn’t load part of this scene."
                      : "This is taking longer than expected."}
                  </p>
                  <button
                    className="scene-loading-retry"
                    type="button"
                    onClick={() => window.location.reload()}
                  >
                    Retry
                  </button>
                </>
              ) : (
                <>
                  <div
                    className="scene-loading-progress"
                    role="progressbar"
                    aria-label={`${activeLoadingBundle} bundle progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={loadingPercent}
                  >
                    <span style={{ width: `${loadingPercent}%` }} />
                  </div>
                  <p className="scene-loading-status">
                    <span className="scene-loading-percentage">
                      {loadingPercent}%
                    </span>{" "}
                    {activeLoadingBundle === "cabin"
                      ? cabinAssetsTotal > 0
                        ? `${cabinAssetsLoaded} of ${cabinAssetsTotal} cabin assets`
                        : "Resolving cabin resources"
                      : sceneAssetsTotal > 0
                      ? `${sceneAssetsLoaded} of ${sceneAssetsTotal} trail assets`
                      : "Resolving trail resources"}
                  </p>
                </>
              )}
            </div>
          </div>
        )}
        <div
          className="scene-canvas-shell"
          style={canvasVisibilityStyle}
          aria-hidden={!isInitialSceneReady}
        >
          <Canvas
            key={qualityTier}
            shadows={quality.shadows}
            camera={{
              position: CAMERA_PRESETS.overview.position,
              fov: CAMERA_PRESETS.overview.fov,
            }}
            dpr={[1, quality.dprCap]}
            gl={{ alpha: true, antialias: quality.antialias }}
            onPointerMissed={handleSceneBackgroundDismiss}
            onCreated={({ camera }) => {
              camera.lookAt(...CAMERA_PRESETS.overview.lookAt);
            }}
          >
            <SceneErrorBoundary
              onError={() => setFailedBundle(activeLoadingBundle ?? "overview")}
            >
              <Suspense fallback={null}>
                <SceneReadyReporter
                  onReady={() => setIsInitialSceneReady(true)}
                />
              <CameraRig
                targetKey={focusTarget}
                isTransitioning={isTransitioning}
                reducedMotion={reducedMotion}
                onTransitionProgress={(target, progress) => {
                  if (reducedMotion) return;
                  if (target !== "cabinInterior" || !isCabinFadePending) return;
                  // Finish covering the scene before the camera crosses the
                  // cabin wall, rather than starting the fade at the endpoint.
                  if (progress < 0.82) return;
                  setCabinTransitionFadeState("fade-out");
                  setIsCabinFadePending(false);
                }}
                onTransitionEnd={(completedTarget) => {
                  if (completedTarget === "cabinInterior") {
                    setIsCabinCameraTransitionComplete(true);
                    if (isCabinInteriorRevealed) {
                      setIsCabinFadePending(false);
                      setCabinTransitionFadeState("idle");
                      setInteractionState("cabinCloseup");
                    }
                    return;
                  }
                  if (completedTarget === "overview") {
                    if (
                      !reducedMotion &&
                      (cabinTransitionFadeState === "fade-out" ||
                        cabinTransitionFadeState === "black")
                    ) {
                      setCabinTransitionFadeState("fade-in");
                      scheduleCabinFadeReset(320);
                    } else {
                      setCabinTransitionFadeState("idle");
                    }
                    setIsCabinFadePending(false);
                    setInteractionState("idleOverview");
                    return;
                  }
                  setInteractionState(
                    completedTarget === "billboard"
                      ? "billboardCloseup"
                      : completedTarget === "cabinDartboard"
                        ? "dartboardCloseup"
                        : completedTarget === "tablets"
                          ? "tabletsCloseup"
                          : completedTarget === "introduction"
                            ? "introductionCloseup"
                            : "chasing50Closeup",
                  );
                }}
              />
              <FreeModeCameraPositioner
                enabled={isFreeModeEnabled}
                focusTarget={focusTarget}
              />
              <FreeModeKeyboardPan
                enabled={isFreeModeEnabled}
                controlsRef={freeModeControlsRef}
              />
              {isFreeModeEnabled && (
                <OrbitControls
                  ref={freeModeControlsRef}
                  enableDamping
                  dampingFactor={0.08}
                  minDistance={1.4}
                  maxDistance={42}
                  enablePan
                  panSpeed={0.9}
                  zoomSpeed={0.85}
                  screenSpacePanning={false}
                  maxPolarAngle={Math.PI * 0.47}
                  minPolarAngle={Math.PI * 0.14}
                  target={
                    focusTarget === "cabinInterior"
                      ? [0.35, 1.15, -1.4]
                      : [0.2, 0.9, 0.5]
                  }
                />
              )}
              <LightingAtmosphere
                qualityTier={qualityTier}
                backgroundColor={
                  (focusTarget === "cabinInterior" ||
                    focusTarget === "cabinDartboard") &&
                  !isCabinInteriorRevealed
                    ? "#060709"
                    : undefined
                }
              />
              <LowPolyEnvironment
                mapVisible={!isCabinInteriorTarget}
                mapInteractiveEnabled={
                  interactionState === "chasing50Closeup" && !isFreeModeEnabled
                }
                onStateSelect={(stateId, trigger) => {
                  lastTriggerRef.current = trigger;
                  setSelectedStateId(stateId);
                }}
                qualityTier={qualityTier}
                tabletsInteractiveEnabled={
                  isOverviewState && !isFreeModeEnabled
                }
                tabletsDetailInteractiveEnabled={
                  interactionState === "tabletsCloseup" && !experienceSelection
                }
                tabletsHovered={interactionState === "hoverTablets"}
                onTabletsHoverChange={(hovered) =>
                  updateHover("tablets", hovered)
                }
                onTabletsClick={handleFocusClick}
                onTabletDetailSelect={selectExperience}
                activeExperienceId={experienceSelection?.id ?? null}
                experiencePatchesRef={experiencePatchesRef}
                tabletsRef={tabletsRef}
                chasing50SignRef={chasing50SignRef}
                chasing50InteractiveEnabled={canUseChasing50Sign}
                chasing50Hovered={
                  interactionState === "hoverChasing50" ||
                  isChasing50CloseupHovered
                }
                onChasing50HoverChange={(hovered) => {
                  if (interactionState === "chasing50Closeup") {
                    setIsChasing50CloseupHovered(hovered);
                    return;
                  }
                  updateHover("chasing50", hovered);
                }}
                onChasing50Click={handleChasing50SignClick}
                reducedMotion={reducedMotion}
              />
              <IntroductionLandmark
                landmarkRef={introductionRef}
                introHandleRef={introductionHandleRef}
                portraitLifted={introductionDialog?.kind === "introduction"}
                interactiveEnabled={!isFreeModeEnabled && isOverviewState}
                detailInteractiveEnabled={canUseIntroductionActions}
                hoverEnabled={!isFreeModeEnabled && isOverviewState}
                hovered={
                  interactionState === "hoverIntroduction" ||
                  isIntroductionCloseupHovered
                }
                keyCardHovered={isKeyCardHovered || isKeyCardFocused}
                onHoverChange={(hovered) => {
                  if (interactionState === "introductionCloseup") {
                    setIsIntroductionCloseupHovered(hovered);
                    return;
                  }
                  updateHover("introduction", hovered);
                }}
                onClick={() => {
                  if (interactionState === "introductionCloseup") {
                    openIntroduction();
                    return;
                  }
                  handleFocusClick("introduction");
                }}
                onKeyCardHoverChange={setIsKeyCardHovered}
                onKeyCardClick={openResume}
              />
              <Billboard
                billboardRef={billboardRef}
                notesHandleRef={billboardNotesRef}
                interactiveEnabled={isOverviewState && !isFreeModeEnabled}
                notesInteractive={interactionState === "billboardCloseup"}
                hovered={interactionState === "hoverBillboard"}
                onHoverChange={(hovered) => updateHover("billboard", hovered)}
                onClick={() => handleFocusClick("billboard")}
                onNoteClick={selectProject}
                activeNoteId={projectSelection?.id ?? null}
                hideThumbnails={cabinTransitionFadeState !== "idle"}
                reducedMotion={reducedMotion}
              />
              {!isCabinInteriorRevealed && (
                <Cabin
                  cabinRef={cabinRef}
                  interactiveEnabled={isOverviewState && !isFreeModeEnabled}
                  hovered={interactionState === "hoverCabin"}
                  isDoorOpen={isCabinDoorOpen}
                  onHoverChange={(hovered) => updateHover("cabin", hovered)}
                  onClick={() => handleFocusClick("cabin")}
                />
              )}
              </Suspense>
              {(focusTarget === "cabinInterior" ||
                focusTarget === "cabinDartboard") && (
                <Suspense fallback={null}>
                  <SceneReadyReporter
                    onReady={() => setIsCabinBundleReady(true)}
                  />
                  <CabinInterior
                    qualityTier={qualityTier}
                    visible={isCabinInteriorRevealed}
                    photosInteractive={
                      interactionState === "cabinCloseup" && !isFreeModeEnabled
                    }
                    onPhotoSelect={(photoId) =>
                      setSelectedGalleryPhotoId(photoId)
                    }
                    onDartboardSelect={handleDartboardSelect}
                  />
                </Suspense>
              )}
            </SceneErrorBoundary>
          </Canvas>
        </div>
        {interactionState === "billboardCloseup" && (
          <nav className="scene-project-notes" aria-label="Billboard projects" hidden={projectSelection !== null}>
            {PROJECT_NOTES.map((project) => (
              <button
                key={project.id}
                ref={(control) => { projectControlsRef.current[project.id] = control; }}
                type="button"
                aria-haspopup="dialog"
                onClick={() => selectProject(project.id)}
              >
                {project.title}
              </button>
            ))}
          </nav>
        )}
        {interactionState === "tabletsCloseup" && (
          <nav className="scene-experience-patches" aria-label="Campfire roles" hidden={experienceSelection !== null}>
            {EXPERIENCE_ENTRIES.map((entry) => (
              <button
                key={entry.id}
                ref={(control) => { experienceControlsRef.current[entry.id] = control; }}
                type="button"
                aria-haspopup="dialog"
                onClick={() => selectExperience(entry.id)}
              >
                {entry.company}
              </button>
            ))}
          </nav>
        )}
        {interactionState === "introductionCloseup" && (
          <nav className="scene-introduction-actions" aria-label="Backpack" hidden={!canUseIntroductionActions}>
            <button ref={readIntroductionRef} type="button" aria-haspopup="dialog" onClick={openIntroduction}>
              Read Introduction
            </button>
            <button
              ref={resumeTriggerRef}
              type="button"
              aria-haspopup="dialog"
              data-tag-highlight={isKeyCardHovered || isKeyCardFocused || undefined}
              onFocus={(event) => setIsKeyCardFocused(event.currentTarget.matches(":focus-visible"))}
              onBlur={() => setIsKeyCardFocused(false)}
              onPointerEnter={() => setIsKeyCardHovered(true)}
              onPointerLeave={() => setIsKeyCardHovered(false)}
              onClick={openResume}
            >
              Resume &amp; contact
            </button>
          </nav>
        )}
      </div>

      <header
        className={`scene-brand ${
          reducedMotion ? "motion-reduced" : "anim-enter"
        }`}
        aria-label="Site title"
      >
        <h1>Ben Goulet</h1>
        <p>an interactive portfolio</p>
      </header>

      {isInitialSceneReady && (
        <button
          type="button"
          className="skip-link"
          ref={projectsTriggerRef}
          tabIndex={canApproachLandmark ? 0 : -1}
          aria-disabled={!canApproachLandmark}
          onClick={() => {
            if (canApproachLandmark) handleFocusClick("billboard");
          }}
        >
          Projects
        </button>
      )}

      {isInitialSceneReady && (
        <button
          type="button"
          className="skip-link"
          ref={experienceTriggerRef}
          tabIndex={canApproachLandmark ? 0 : -1}
          aria-disabled={!canApproachLandmark}
          onClick={() => {
            if (canApproachLandmark) handleFocusClick("tablets");
          }}
        >
          Experience
        </button>
      )}

      {isInitialSceneReady && (
        <button
          type="button"
          className="skip-link"
          ref={introductionTriggerRef}
          tabIndex={canApproachLandmark ? 0 : -1}
          aria-disabled={!canApproachLandmark}
          onClick={() => {
            if (canApproachLandmark) handleFocusClick("introduction");
          }}
        >
          Introduction
        </button>
      )}

      {isInitialSceneReady && (
        <button
          type="button"
          className="skip-link"
          tabIndex={canUseChasing50Sign && !isDetailDialogOpen ? 0 : -1}
          aria-disabled={!canUseChasing50Sign}
          onClick={(event) => {
            if (!canUseChasing50Sign || isDetailDialogOpen) return;
            if (interactionState === "chasing50Closeup") lastTriggerRef.current = event.currentTarget;
            handleChasing50SignClick();
          }}
        >
          Chasing 50
        </button>
      )}

      {isInitialSceneReady && onSimpleVersionRequested && (
        <button
          className="scene-simple-version"
          type="button"
          onClick={onSimpleVersionRequested}
        >
          View simple version
        </button>
      )}

      {interactionState === "billboardCloseup" && projectSelection && selectedNote && (
        <ProjectSheet
          key={selectedNote.id}
          project={selectedNote}
          origin={projectSelection.origin}
          titleId={noteTitleId}
          closing={projectSelection.closing}
          reducedMotion={reducedMotion}
          onClose={closeNoteDetail}
          onDismiss={dismissProject}
        />
      )}

      {selectedState && (
        <StateDetailCard
          key={selectedState.id}
          story={selectedState}
          titleId={stateTitleId}
          onClose={() => setSelectedStateId(null)}
          motionClass={detailCardStateClass(false)}
        />
      )}

      {interactionState === "tabletsCloseup" && experienceSelection && selectedExperience && (
        <ExperienceRoleSheet
          key={selectedExperience.id}
          entry={selectedExperience}
          origin={experienceSelection.origin}
          titleId={experienceTitleId}
          closing={experienceSelection.closing}
          reducedMotion={reducedMotion}
          onClose={closeExperienceDetail}
          onDismiss={dismissExperience}
        />
      )}

      {introductionDialog?.kind === "introduction" && (
        <IntroductionSpread origin={introductionDialog.origin} reducedMotion={reducedMotion} onClose={closeIntroductionDialog} />
      )}

      {introductionDialog?.kind === "resume" && (
        <div
          className={`note-detail resume-contact-overlay ${detailCardStateClass(false)}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeIntroductionDialog();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              if (!event.repeat) closeIntroductionDialog();
            }
          }}
        >
          <div
            className={`detail-content-card introduction-detail-card resume-contact-card ${detailCardStateClass(false)}`}
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="resume-contact-title"
            tabIndex={-1}
          >
            <button className="detail-close resume-contact-close" type="button" onClick={closeIntroductionDialog}>
              Close <span aria-hidden="true">×</span>
            </button>
            <p className="resume-contact-eyebrow">Resume &amp; contact</p>
            <h2 id="resume-contact-title">Let&apos;s connect.</h2>
            <p className="resume-contact-intro">
              View my official resume or reach out directly. I&apos;m always
              happy to talk about engineering opportunities and interesting
              projects.
            </p>
            <div className="resume-contact-actions">
              <a href={`mailto:${INTRODUCTION_CONTACT.email}`}>
                <span>Email</span>
                <strong>{INTRODUCTION_CONTACT.email}</strong>
              </a>
              <a href={INTRODUCTION_CONTACT.phoneHref}>
                <span>Phone</span>
                <strong>{INTRODUCTION_CONTACT.phone}</strong>
              </a>
              <a
                className="resume-primary-action"
                href={INTRODUCTION_CONTACT.resumeHref}
                target="_blank"
                rel="noreferrer"
              >
                View official resume <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {interactionState === "chasing50Closeup" && isChasing50DialogOpen && (
        <article
          className={`note-detail ${detailCardStateClass(false)}`}
          aria-live="polite"
          onClick={closeChasing50Dialog}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closeChasing50Dialog();
            }
          }}
        >
          <div
            className={`detail-content-card introduction-detail-card ${detailCardStateClass(
              false,
            )}`}
            ref={modalRef}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="chasing50-title"
            tabIndex={-1}
          >
            <div className="introduction-detail-layout">
              <Image
                src="/elcap.jpg"
                alt="Chasing 50 thumbnail"
                width={520}
                height={460}
              />
              <section className="introduction-detail-copy">
                <h2 id="chasing50-title">Chasing 50</h2>
                <p>
                  {"I love travelling and climbing, and have wanted to travel across the country for years now. This summer I got into peakbagging, and shortly after I learned about highpointing. It's a fascinating and diverse journey; your next state might be a short walk to Jerimoth Hill, a drive 4 hours to the 'remote' Mt. Sunflower, or a multi-week expedition to Denali's chilling peak. So, I've taken up the personal project of reaching the highest point in all 50 states! I'll be tackling the northeast this fall, enjoying the foliage, and updating the map for the first time - you can track my chase for 50 here!"}
                </p>
                <p></p>
                <p></p>
              </section>
            </div>
          </div>
        </article>
      )}

      {interactionState === "cabinCloseup" && selectedGalleryPhoto && (
        <article
          className={`note-detail ${detailCardStateClass(false)}`}
          aria-live="polite"
          onClick={closeGalleryDetail}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closeGalleryDetail();
            }
          }}
        >
          <div
            className={`detail-content-card gallery-detail-card darts-detail-card ${detailCardStateClass(
              false,
            )}`}
            ref={modalRef}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="gallery-title"
            tabIndex={-1}
          >
            {"videoEmbedUrl" in selectedGalleryPhoto &&
            selectedGalleryPhoto.videoEmbedUrl ? (
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  paddingBottom: "56.25%",
                  borderRadius: 16,
                  overflow: "hidden",
                  marginBottom: "0.8rem",
                }}
              >
                <iframe
                  src={selectedGalleryPhoto.videoEmbedUrl}
                  title={selectedGalleryPhoto.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    border: 0,
                  }}
                />
              </div>
            ) : (
              <Image
                src={selectedGalleryPhoto.imageSrc}
                alt={selectedGalleryPhoto.title}
                width={720}
                height={480}
              />
            )}
            <h2 id="gallery-title">{selectedGalleryPhoto.title}</h2>
            <p>{selectedGalleryPhoto.description}</p>
            {selectedGalleryPhoto.descriptionList?.length ? (
              <ul>
                {selectedGalleryPhoto.descriptionList.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </article>
      )}

      {interactionState === "dartboardCloseup" && (
        <article
          className={`note-detail ${detailCardStateClass(false)}`}
          aria-live="polite"
        >
          <div
            className={`detail-content-card gallery-detail-card darts-detail-card ${detailCardStateClass(
              false,
            )}`}
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label="Darts minigame"
            tabIndex={-1}
          >
            <div className="darts-header">
              <h2>Darts — Round {dartRound}</h2>
              <p>
                <span>
                  Score <strong>{dartScore}</strong>
                </span>
                <span>
                  Throws left <strong>{dartThrowsLeft}</strong>
                </span>
              </p>
            </div>
            <div
              className="darts-board"
              role="button"
              tabIndex={0}
              aria-label="Dartboard target"
              onPointerEnter={handleDartboardAimMove}
              onPointerMove={handleDartboardAimMove}
              onPointerDown={handleDartboardThrow}
              onKeyDown={handleDartboardKeyboardThrow}
              style={{
                cursor: dartThrowsLeft > 0 ? "crosshair" : "default",
              }}
            >
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: `${((dartReticle.x + 1) / 2) * 100}%`,
                  top: `${(50 - dartReticle.y * 50).toFixed(2)}%`,
                  transform: "translate(-50%, -50%)",
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  border: "2px solid rgba(255, 255, 255, 0.95)",
                  boxShadow: "0 0 0 2px rgba(0, 0, 0, 0.35)",
                  pointerEvents: "none",
                }}
              />
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: `${((dartReticle.x + 1) / 2) * 100}%`,
                  top: `${(50 - dartReticle.y * 50).toFixed(2)}%`,
                  transform: "translate(-50%, -50%)",
                  width: 4,
                  height: 24,
                  background: "rgba(255, 255, 255, 0.92)",
                  pointerEvents: "none",
                }}
              />
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: `${((dartReticle.x + 1) / 2) * 100}%`,
                  top: `${(50 - dartReticle.y * 50).toFixed(2)}%`,
                  transform: "translate(-50%, -50%)",
                  width: 24,
                  height: 4,
                  background: "rgba(255, 255, 255, 0.92)",
                  pointerEvents: "none",
                }}
              />
              {lastDartHit && (
                <span
                  aria-hidden
                  style={{
                    position: "absolute",
                    left: `${((lastDartHit.x + 1) / 2) * 100}%`,
                    top: `${(50 - lastDartHit.y * 50).toFixed(2)}%`,
                    transform: "translate(-50%, -50%)",
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    border: "2px solid #fff",
                    background: "#0f172a",
                    boxShadow: "0 0 0 2px rgba(15, 23, 42, 0.35)",
                  }}
                />
              )}
            </div>
            <div className="darts-actions">
              <button
                className="detail-close darts-action-button"
                type="button"
                onClick={startNewDartsRound}
              >
                New Round
              </button>
            </div>
          </div>
        </article>
      )}

      {!isOverviewState &&
        !isTransitioning &&
        !isCabinExitTransitionPending && (
          <button
            className="scene-back"
            aria-label={
              projectSelection
                ? "Return to project billboard"
                : experienceSelection ? "Return to campfire"
                  : introductionDialog ? "Return to backpack" : "Return to overview"
            }
            onClick={handleBackNavigation}
          >
            ←
          </button>
        )}
      {SHOW_FREE_MODE && canToggleFreeMode && (
        <div className="scene-free-mode-group">
          <button
            className="scene-free-mode-help"
            type="button"
            aria-label="Show Free Mode controls"
            aria-describedby="free-mode-guide"
          >
            ?
          </button>
          <aside
            className="scene-free-mode-tooltip"
            id="free-mode-guide"
            role="tooltip"
          >
            <div className="free-mode-copy">
              <strong>Explore the island</strong>
              <span>Turn on Free Mode to roam anywhere at your own pace.</span>
            </div>
            <div className="free-mode-controls" aria-label="Free Mode controls">
              <div className="free-mode-move-keys" aria-label="W A S D to move">
                <kbd className="free-mode-key-w">W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd>
              </div>
              <span className="free-mode-control-label">Move</span>
              <div className="free-mode-extra-controls">
                <span>
                  <kbd>Space</kbd> Rise
                </span>
                <span>
                  <kbd>Shift</kbd> Lower
                </span>
                <span>
                  <span className="free-mode-mouse-icon" aria-hidden>
                    ↖
                  </span>{" "}
                  Drag to look
                </span>
              </div>
            </div>
          </aside>
          <button
            className={`scene-free-mode ${isFreeModeEnabled ? "is-enabled" : ""}`}
            type="button"
            aria-pressed={isFreeModeEnabled}
            onClick={() => setIsFreeModeEnabled((current) => !current)}
          >
            Free Mode: {isFreeModeEnabled ? "On" : "Off"}
          </button>
        </div>
      )}
    </main>
  );
}
