"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import dynamic from "next/dynamic";
import {
  Component,
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ErrorInfo,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type ReactNode,
} from "react";
import type { Group } from "three";
import { PerspectiveCamera, Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Billboard } from "./Billboard";
import { Cabin } from "./Cabin";
import { scheduleCabinWork } from "./cabinPreparation";
import { CameraRig } from "./CameraRig";
import { LightingAtmosphere } from "./LightingAtmosphere";
import { LowPolyEnvironment, type ProjectStumpsHandle } from "./LowPolyEnvironment";
import { InteractionState, InteractiveTarget } from "./types";
import { CABIN_INTERIOR_ARTWORKS, CONTROLLER_VIDEO, DRAGON_GATE_ARTWORK, GALLERY_PHOTOS } from "./cabinAssets";
import { GALLERY_CRT_ID, type GalleryControllerPickup, type GalleryMediaOrigin } from "./galleryPresentation";
import { GalleryVhsViewer } from "./GalleryVhsViewer";
import { GalleryViewer } from "./GalleryViewer";
import { HeldController } from "./HeldController";
import { HeldPokerCase } from "./HeldPokerCase";
import { LandmarkTimeline, type BoardTimelineAnchor } from "./LandmarkTimeline";
import { handleOverlayKeyDown, OverlayFocusGuard } from "./overlayDismissal";
import type { GalleryPokerPickup } from "./galleryPoker";
import type { GalleryVhsPickup } from "./galleryVhs";
import { PROJECT_NOTE_RECORD } from "./projectNotes";
import { ProjectSheet } from "./ProjectSheet";
import { EXPERIENCE_RECORD } from "./experienceData";
import { ExperienceRoleSheet } from "./ExperienceRoleSheet";
import type { ExperiencePatchOrigin, ExperiencePatchesHandle } from "./experiencePatch";
import type { ProjectMarkerOrigin } from "./projectTrailMarker";
import { STATE_STORIES } from "./stateEntries";
import { StateDetailCard } from "./StateDetailCard";
import { Chasing50Journal } from "./Chasing50Journal";
import type { Chasing50BookHandle, Chasing50BookOrigin } from "./chasing50Cover";
import {
  CAMERA_PRESETS,
  FocusTarget,
  SCENE_QUALITY_PRESETS,
  type SceneQualityTier,
} from "@/config/sceneConfig";
import { IntroductionLandmark } from "./IntroductionLandmark";
import { IntroductionSpread } from "./IntroductionSpread";
import { HeldLuggageTag } from "./HeldLuggageTag";
import type { IntroductionHandle, IntroductionOrigin } from "./introductionPresentation";
import type { LuggageTagPickup } from "./luggageTagPickup";
import { SceneLoadingOverlay, type SceneBundle } from "./SceneLoadingOverlay";

const CabinInterior = dynamic(
  async () => {
    const cabinModule = await import("./CabinInterior");
    cabinModule.preloadCabinInteriorAssets();
    return cabinModule.CabinInterior;
  },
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

export function AdventureScene() {
  const sceneRef = useRef<HTMLElement>(null);
  const projectStumpsRef = useRef<ProjectStumpsHandle>(null);
  const projectsTriggerRef = useRef<HTMLButtonElement>(null);
  const projectControlsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const cabinRef = useRef<Group>(null);
  const islandRef = useRef<Group>(null);
  const lightsRef = useRef<Group>(null);
  const experiencePatchesRef = useRef<ExperiencePatchesHandle>(null);
  const experienceTriggerRef = useRef<HTMLButtonElement>(null);
  const experienceControlsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const introductionRef = useRef<Group>(null);
  const introductionHandleRef = useRef<IntroductionHandle>(null);
  const introductionTriggerRef = useRef<HTMLButtonElement>(null);
  const readIntroductionRef = useRef<HTMLButtonElement>(null);
  const resumeTriggerRef = useRef<HTMLButtonElement>(null);
  const chasing50BookRef = useRef<Chasing50BookHandle>(null);
  const chasing50ApproachRef = useRef<HTMLButtonElement>(null);
  const chasing50TriggerRef = useRef<HTMLButtonElement>(null);
  const chasing50MapRef = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLElement | SVGElement | null>(null);
  const queuedTimelineEntryRef = useRef<{ id: string; control: HTMLButtonElement } | null>(null);
  const backToIslandRef = useRef<HTMLButtonElement>(null);
  const wasDetailDialogOpen = useRef(false);
  const noteTitleId = useId();
  const experienceTitleId = useId();
  const stateTitleId = useId();

  const [interactionState, setInteractionState] =
    useState<InteractionState>("idleOverview");
  const [focusTarget, setFocusTarget] = useState<FocusTarget>("overview");
  const [boardTimelineAnchor, setBoardTimelineAnchor] = useState<BoardTimelineAnchor | null>(null);
  const [projectSelection, setProjectSelection] = useState<{
    id: string;
    origin: ProjectMarkerOrigin | null;
    closing: boolean;
  } | null>(null);
  const [experienceSelection, setExperienceSelection] = useState<{
    id: string;
    origin: ExperiencePatchOrigin | null;
    closing: boolean;
  } | null>(null);
  const [gallerySelection, setGallerySelection] = useState<{
    id: string;
    origin: GalleryMediaOrigin | null;
    closing: boolean;
    vhs?: GalleryVhsPickup;
  } | null>(null);
  const [controllerSelection, setControllerSelection] = useState<{
    pickup: GalleryControllerPickup;
    closing: boolean;
  } | null>(null);
  const [pokerPickup, setPokerPickup] = useState<GalleryPokerPickup | null>(null);
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [introductionDialog, setIntroductionDialog] = useState<
    { kind: "introduction"; origin: IntroductionOrigin | null } | { kind: "resume"; pickup: LuggageTagPickup; closing: boolean } | null
  >(null);
  const [isIntroductionCloseupHovered, setIsIntroductionCloseupHovered] =
    useState(false);
  const [chasing50Journal, setChasing50Journal] = useState<{ origin: Chasing50BookOrigin | null } | null>(null);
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
  const [shouldPrepareCabin, setShouldPrepareCabin] = useState(false);
  const [cabinPreparation, setCabinPreparation] = useState<"preparing" | "ready" | "failed">("preparing");
  const [isCabinEntryPending, setIsCabinEntryPending] = useState(false);
  const [isInitialSceneReady, setIsInitialSceneReady] = useState(false);
  const overviewProgress = useProgress((state) => isInitialSceneReady ? null : state);
  const isCabinInteriorTarget =
    focusTarget === "cabinInterior" || focusTarget === "cabinDartboard";
  const [failedBundle, setFailedBundle] = useState<SceneBundle | null>(null);
  const [timedOutBundle, setTimedOutBundle] = useState<SceneBundle | null>(null);
  const canvasVisibilityStyle: CSSProperties | undefined = isInitialSceneReady
    ? undefined
    : { opacity: 0, pointerEvents: "none" };
  const shouldShowInitialLoadingOverlay = !isInitialSceneReady;
  const activeLoadingBundle: SceneBundle | null = shouldShowInitialLoadingOverlay
    ? "overview"
    : isCabinEntryPending || (isCabinInteriorTarget && cabinPreparation === "failed")
    ? "cabin"
    : null;

  const markCabinPrepared = useCallback(() => setCabinPreparation("ready"), []);
  const markCabinPreparationFailed = useCallback((error: unknown) => {
    console.error("Unable to prepare the Gallery cabin", error);
    setCabinPreparation("failed");
  }, []);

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
    gallerySelection !== null ||
    controllerSelection !== null ||
    pokerPickup !== null ||
    selectedStateId !== null ||
    introductionDialog !== null ||
    chasing50Journal !== null;
  const isOverviewState = !isCabinEntryPending && (
    interactionState === "idleOverview" ||
    interactionState === "hoverBillboard" ||
    interactionState === "hoverCabin" ||
    interactionState === "hoverCampfire" ||
    interactionState === "hoverIntroduction" ||
    interactionState === "hoverChasing50");
  const canApproachLandmark = isOverviewState && !isFreeModeEnabled && !isDetailDialogOpen;
  const showIntroductionControls = interactionState === "introductionCloseup" && !isFreeModeEnabled;
  const canUseIntroductionActions = showIntroductionControls && !isDetailDialogOpen;
  const canToggleFreeMode =
    !isDetailDialogOpen &&
    !isCabinEntryPending &&
    !isTransitioning &&
    !isCabinExitTransitionPending &&
    (focusTarget === "overview" || focusTarget === "cabinInterior");
  const canDismissViaBackgroundClick =
    interactionState === "billboardCloseup" ||
    interactionState === "campfireCloseup" ||
    interactionState === "introductionCloseup" ||
    interactionState === "chasing50Closeup" ||
    interactionState === "dartboardCloseup";
  const canDismissSceneSelection =
    canDismissViaBackgroundClick && !isDetailDialogOpen && !isTransitioning;

  const selectedNote = projectSelection ? PROJECT_NOTE_RECORD[projectSelection.id] : null;
  const selectedExperience = experienceSelection ? EXPERIENCE_RECORD[experienceSelection.id] : null;
  const timelineLandmark = interactionState === "billboardCloseup" ? "Experience"
    : interactionState === "campfireCloseup" ? "Projects"
    : null;
  const timelineTitleId = selectedNote ? noteTitleId
    : selectedExperience ? `${experienceTitleId}-company ${experienceTitleId}`
    : undefined;
  const selectedGalleryPhoto = gallerySelection
    ? ([...GALLERY_PHOTOS, ...CABIN_INTERIOR_ARTWORKS, DRAGON_GATE_ARTWORK, CONTROLLER_VIDEO].find(
        (photo) => photo.id === gallerySelection.id,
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
    if (overviewProgress && overviewProgress.errors.length >= 3) {
      setFailedBundle((current) => current ?? "overview");
    }
  }, [overviewProgress]);

  useEffect(() => {
    if (!isInitialSceneReady || shouldPrepareCabin) return;
    return scheduleCabinWork(() => {
      startTransition(() => setShouldPrepareCabin(true));
    });
  }, [isInitialSceneReady, shouldPrepareCabin]);

  // The controls mount in the scene's HTML portals once the camera arrives.
  const registerProjectControl = useCallback((id: string, control: HTMLButtonElement | null) => {
    projectControlsRef.current[id] = control;
    if (control && document.activeElement === projectsTriggerRef.current) {
      control.focus({ preventScroll: true });
    }
  }, []);

  const registerExperienceControl = useCallback((id: string, control: HTMLButtonElement | null) => {
    experienceControlsRef.current[id] = control;
    if (control && document.activeElement === experienceTriggerRef.current) {
      control.focus({ preventScroll: true });
    }
  }, []);

  const registerIntroductionControl = useCallback((id: string, control: HTMLButtonElement | null) => {
    if (id === "resume") {
      resumeTriggerRef.current = control;
      return;
    }
    readIntroductionRef.current = control;
    if (document.activeElement === introductionTriggerRef.current) {
      control?.focus({ preventScroll: true });
    }
  }, []);

  const openProject = useCallback((id: string, control?: HTMLButtonElement) => {
    const origin = projectStumpsRef.current?.capture(id, Boolean(control)) ?? null;
    lastTriggerRef.current = control ?? projectControlsRef.current[id] ?? projectsTriggerRef.current;
    setProjectSelection({ id, origin, closing: false });
  }, []);

  const selectProject = useCallback((id: string, control?: HTMLButtonElement) => {
    if (interactionState !== "campfireCloseup") return;
    if (!projectSelection) {
      openProject(id, control);
    } else if (control && (projectSelection.id !== id || projectSelection.closing)) {
      queuedTimelineEntryRef.current = { id, control };
      setProjectSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
    }
  }, [interactionState, openProject, projectSelection]);

  const closeNoteDetail = useCallback(() => {
    queuedTimelineEntryRef.current = null;
    setProjectSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
  }, []);

  const dismissProject = useCallback(() => {
    const next = queuedTimelineEntryRef.current;
    queuedTimelineEntryRef.current = null;
    if (next) openProject(next.id, next.control);
    else setProjectSelection((current) => current?.closing ? null : current);
  }, [openProject]);

  const openExperience = useCallback((id: string, control?: HTMLButtonElement) => {
    const origin = experiencePatchesRef.current?.capture(id, Boolean(control)) ?? null;
    lastTriggerRef.current = control ?? experienceControlsRef.current[id] ?? experienceTriggerRef.current;
    setExperienceSelection({ id, origin, closing: false });
  }, []);

  const selectExperience = useCallback((id: string, control?: HTMLButtonElement) => {
    if (interactionState !== "billboardCloseup") return;
    if (!experienceSelection) {
      openExperience(id, control);
    } else if (control && (experienceSelection.id !== id || experienceSelection.closing)) {
      queuedTimelineEntryRef.current = { id, control };
      setExperienceSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
    }
  }, [experienceSelection, interactionState, openExperience]);

  const closeExperienceDetail = useCallback(() => {
    queuedTimelineEntryRef.current = null;
    setExperienceSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
  }, []);

  const dismissExperience = useCallback(() => {
    const next = queuedTimelineEntryRef.current;
    queuedTimelineEntryRef.current = null;
    if (next) openExperience(next.id, next.control);
    else setExperienceSelection((current) => current?.closing ? null : current);
  }, [openExperience]);

  const openIntroduction = useCallback(() => {
    if (!canUseIntroductionActions) return;
    const origin = introductionHandleRef.current?.capture() ?? null;
    lastTriggerRef.current = readIntroductionRef.current;
    setIntroductionDialog((current) => current ?? { kind: "introduction", origin });
  }, [canUseIntroductionActions]);

  const openResume = useCallback((pickup: LuggageTagPickup) => {
    if (!canUseIntroductionActions) {
      pickup.restore();
      return;
    }
    lastTriggerRef.current = resumeTriggerRef.current;
    setIntroductionDialog((current) => current ?? { kind: "resume", pickup, closing: false });
  }, [canUseIntroductionActions]);

  const closeIntroductionDialog = useCallback(() => {
    setIntroductionDialog((current) => {
      if (current?.kind !== "resume") return null;
      return current.closing ? current : { ...current, closing: true };
    });
  }, []);

  const dismissResume = useCallback(() => {
    setIntroductionDialog((current) => current?.kind === "resume" && current.closing ? null : current);
  }, []);

  const closeGalleryDetail = useCallback(() => {
    setGallerySelection((current) => current && !current.closing ? { ...current, closing: true } : current);
  }, []);

  const dismissGalleryDetail = useCallback(() => {
    setGallerySelection((current) => current?.closing ? null : current);
  }, []);

  const openGalleryDetail = useCallback((id: string, origin: GalleryMediaOrigin | null, control: HTMLButtonElement | null) => {
    lastTriggerRef.current = control;
    setGallerySelection((current) => current ?? { id, origin, closing: false });
  }, []);

  const openVhs = useCallback((vhs: GalleryVhsPickup, origin: GalleryMediaOrigin, control: HTMLButtonElement | null) => {
    lastTriggerRef.current = control;
    setGallerySelection((current) => current ?? { id: GALLERY_CRT_ID, origin, closing: false, vhs });
  }, []);

  const openController = useCallback((pickup: GalleryControllerPickup, control: HTMLButtonElement | null) => {
    lastTriggerRef.current = control;
    setControllerSelection((current) => current ?? { pickup, closing: false });
  }, []);

  const closeController = useCallback(() => {
    setControllerSelection((current) => current && !current.closing ? { ...current, closing: true } : current);
  }, []);

  const dismissController = useCallback(() => {
    setControllerSelection((current) => current?.closing ? null : current);
  }, []);

  const playControllerVideo = useCallback(() => {
    setGallerySelection((current) => current ?? { id: CONTROLLER_VIDEO.id, origin: null, closing: false });
  }, []);

  const openPokerCase = useCallback((pickup: GalleryPokerPickup, control: HTMLButtonElement | null) => {
    lastTriggerRef.current = control;
    setPokerPickup((current) => current ?? pickup);
  }, []);

  const dismissPokerCase = useCallback(() => {
    setPokerPickup(null);
  }, []);

  const closeChasing50Journal = useCallback(() => {
    setChasing50Journal(null);
  }, []);

  const exploreChasing50Map = useCallback(() => {
    lastTriggerRef.current = chasing50MapRef.current ?? chasing50TriggerRef.current;
    closeChasing50Journal();
  }, [closeChasing50Journal]);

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
    if (isDetailDialogOpen) modalRef.current?.focus({ preventScroll: true });
  }, [isDetailDialogOpen]);

  useEffect(() => {
    const wasOpen = wasDetailDialogOpen.current;
    wasDetailDialogOpen.current = isDetailDialogOpen;
    if (isDetailDialogOpen || !wasOpen) return;
    const trigger = lastTriggerRef.current;
    (trigger?.isConnected ? trigger : backToIslandRef.current)?.focus({ preventScroll: true });
    lastTriggerRef.current = null;
  }, [isDetailDialogOpen]);

  const updateHover = useCallback(
    (target: InteractiveTarget, hovered: boolean) => {
      setInteractionState((currentState) => {
        const isCurrentOverviewState =
          currentState === "idleOverview" ||
          currentState === "hoverBillboard" ||
          currentState === "hoverCabin" ||
          currentState === "hoverCampfire" ||
          currentState === "hoverIntroduction" ||
          currentState === "hoverChasing50";

        if (!isCurrentOverviewState) return currentState;
        if (!hovered) return "idleOverview";

        return target === "billboard"
          ? "hoverBillboard"
          : target === "cabin"
            ? "hoverCabin"
            : target === "campfire"
              ? "hoverCampfire"
              : target === "introduction"
                ? "hoverIntroduction"
                : "hoverChasing50";
      });
    },
    [],
  );

  const beginFocusTransition = useCallback(
    (target: InteractiveTarget) => {
      document.body.style.cursor = "auto";
      setIsFreeModeEnabled(false);
      setInteractionState("transitioning");
      setFocusTarget(target === "cabin" ? "cabinInterior" : target);
      setIsCabinInteriorRevealed(false);
      setIsCabinCameraTransitionComplete(false);
      setIsCabinDoorOpen(target === "cabin");
      setProjectSelection(null);
      setExperienceSelection(null);
      setGallerySelection(null);
      setControllerSelection(null);
      setPokerPickup(null);
      setIntroductionDialog(null);
      setChasing50Journal(null);

      if (target === "cabin") {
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
    [reducedMotion]
  );

  const handleFocusClick = useCallback((target: InteractiveTarget) => {
    if (!isOverviewState || isTransitioning) return;
    if (target === "cabin" && cabinPreparation !== "ready") {
      document.body.style.cursor = "auto";
      setIsCabinEntryPending(true);
      setShouldPrepareCabin(true);
      return;
    }
    beginFocusTransition(target);
  }, [beginFocusTransition, cabinPreparation, isOverviewState, isTransitioning]);

  useEffect(() => {
    if (!isCabinEntryPending || cabinPreparation !== "ready") return;
    setIsCabinEntryPending(false);
    beginFocusTransition("cabin");
  }, [beginFocusTransition, cabinPreparation, isCabinEntryPending]);

  const showChasing50BookControl = interactionState === "chasing50Closeup" && !isFreeModeEnabled;
  const canUseChasing50Sign = canApproachLandmark || (showChasing50BookControl && !isDetailDialogOpen);

  const registerChasing50Control = useCallback((_id: string, control: HTMLButtonElement | null) => {
    chasing50TriggerRef.current = control;
    if (control && document.activeElement === chasing50ApproachRef.current) {
      control.focus({ preventScroll: true });
    }
  }, []);

  const handleChasing50SignClick = useCallback(() => {
    if (!canUseChasing50Sign) return;
    if (showChasing50BookControl) {
      lastTriggerRef.current = chasing50TriggerRef.current ?? chasing50ApproachRef.current;
      const origin = chasing50BookRef.current?.capture() ?? null;
      setChasing50Journal((current) => current ?? { origin });
      document.body.style.cursor = "auto";
      return;
    }
    handleFocusClick("chasing50");
  }, [canUseChasing50Sign, handleFocusClick, showChasing50BookControl]);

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
    document.body.style.cursor = "auto";
    setIsFreeModeEnabled(false);
    setIsCabinDoorOpen(false);
    setIsCabinInteriorRevealed(false);
    setIsCabinCameraTransitionComplete(false);
    setFocusTarget("overview");
    setInteractionState("transitioning");
    setProjectSelection(null);
    setExperienceSelection(null);
    setGallerySelection(null);
    setControllerSelection(null);
    setPokerPickup(null);
    setIntroductionDialog(null);
    setChasing50Journal(null);
  }, []);

  const handleBackNavigation = useCallback(() => {
    // Dismiss an open detail sheet before leaving its landmark close-up.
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
      setGallerySelection(null);
      setControllerSelection(null);
      setPokerPickup(null);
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

  const handleReturnClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) sceneRef.current?.focus({ preventScroll: true });
    handleBackNavigation();
  };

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
        target.closest(".scene-back--island") ||
        target.closest(".landmark-timeline") ||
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
    if (!isCabinCameraTransitionComplete || cabinPreparation !== "ready") return;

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
    cabinPreparation,
    reducedMotion,
    scheduleCabinFadeReset,
  ]);

  if (failedBundle) {
    return (
      <main id="scene-controls" tabIndex={-1}>
        <SceneLoadingOverlay bundle={failedBundle} solid failure="failed" />
      </main>
    );
  }

  return (
    <main id="scene-controls" ref={sceneRef} tabIndex={-1}>
      <div
        className={`scene-stage ${
          isDetailDialogOpen ? "scene-stage--locked" : ""
        }`}
        inert={isDetailDialogOpen}
      >
        {cabinTransitionFadeState !== "idle" && (
          <div
            className={`cabin-transition-fade cabin-transition-fade--${cabinTransitionFadeState}`}
            aria-hidden="true"
          />
        )}
        {activeLoadingBundle && (
          <SceneLoadingOverlay
            bundle={activeLoadingBundle}
            solid={shouldShowInitialLoadingOverlay}
            failure={activeLoadingBundle === "cabin" && cabinPreparation === "failed" ? "failed" : timedOutBundle ? "timeout" : undefined}
            progress={overviewProgress ? {
              percent: Math.round(overviewProgress.progress),
              loaded: overviewProgress.loaded,
              total: overviewProgress.total,
            } : undefined}
          />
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
                        : completedTarget === "campfire"
                          ? "campfireCloseup"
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
                lightsRef={lightsRef}
                exteriorVisible={!isCabinInteriorRevealed}
                backgroundColor={
                  (focusTarget === "cabinInterior" ||
                    focusTarget === "cabinDartboard") &&
                  !isCabinInteriorRevealed
                    ? "#060709"
                    : undefined
                }
              />
              <group ref={islandRef} visible={!isCabinInteriorRevealed}>
              <LowPolyEnvironment
                active={!isCabinInteriorRevealed}
                mapVisible={!isCabinInteriorTarget}
                mapInteractiveEnabled={showChasing50BookControl && !chasing50Journal}
                mapRef={chasing50MapRef}
                onStateSelect={(stateId, trigger) => {
                  lastTriggerRef.current = trigger;
                  setSelectedStateId(stateId);
                }}
                qualityTier={qualityTier}
                campfireProjects={{
                  interactiveEnabled: canApproachLandmark,
                  projectsInteractive: interactionState === "campfireCloseup" && !projectSelection,
                  showProjectControls: interactionState === "campfireCloseup",
                  hovered: interactionState === "hoverCampfire",
                  onHoverChange: (hovered) => updateHover("campfire", hovered),
                  onClick: () => handleFocusClick("campfire"),
                  onProjectClick: selectProject,
                  onProjectControlRegister: registerProjectControl,
                  stumpsHandleRef: projectStumpsRef,
                }}
                chasing50Trailhead={{
                  bookRef: chasing50BookRef,
                  interactive: canUseChasing50Sign,
                  showBookControl: showChasing50BookControl,
                  hovered: interactionState === "hoverChasing50" || isChasing50CloseupHovered,
                  onRegisterControl: registerChasing50Control,
                  onHoverChange: (hovered) => {
                    if (showChasing50BookControl) {
                      setIsChasing50CloseupHovered(hovered);
                      return;
                    }
                    updateHover("chasing50", hovered);
                  },
                  onSelect: handleChasing50SignClick,
                }}
                reducedMotion={reducedMotion}
              />
              <IntroductionLandmark
                landmarkRef={introductionRef}
                introHandleRef={introductionHandleRef}
                portraitLifted={introductionDialog?.kind === "introduction"}
                interactiveEnabled={!isFreeModeEnabled && isOverviewState}
                detailInteractiveEnabled={canUseIntroductionActions}
                showDetailControls={showIntroductionControls}
                hoverEnabled={!isFreeModeEnabled && isOverviewState}
                hovered={
                  interactionState === "hoverIntroduction" ||
                  isIntroductionCloseupHovered
                }
                reducedMotion={reducedMotion}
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
                onTagSelect={openResume}
                onDetailControlRegister={registerIntroductionControl}
              />
              <Billboard
                patchesHandleRef={experiencePatchesRef}
                interactiveEnabled={canApproachLandmark}
                showRoleControls={interactionState === "billboardCloseup"}
                rolesInteractive={interactionState === "billboardCloseup" && !experienceSelection}
                hovered={interactionState === "hoverBillboard"}
                onHoverChange={(hovered) => updateHover("billboard", hovered)}
                onClick={() => handleFocusClick("billboard")}
                onRoleClick={selectExperience}
                onRoleControlRegister={registerExperienceControl}
                onTimelineAnchorChange={setBoardTimelineAnchor}
                reducedMotion={reducedMotion}
              />
                <Cabin
                  visible={!isCabinInteriorRevealed}
                  cabinRef={cabinRef}
                  interactiveEnabled={isOverviewState && !isFreeModeEnabled}
                  hovered={interactionState === "hoverCabin"}
                  isDoorOpen={isCabinDoorOpen}
                  onHoverChange={(hovered) => updateHover("cabin", hovered)}
                  onClick={() => handleFocusClick("cabin")}
                />
              </group>
              </Suspense>
              {shouldPrepareCabin && (
                <SceneErrorBoundary onError={markCabinPreparationFailed}>
                  <Suspense fallback={null}>
                    <CabinInterior
                      islandRef={islandRef}
                      lightsRef={lightsRef}
                      onPrepared={markCabinPrepared}
                      onPreparationError={markCabinPreparationFailed}
                      qualityTier={qualityTier}
                      visible={isCabinInteriorRevealed}
                      reducedMotion={reducedMotion}
                      photosInteractive={
                        interactionState === "cabinCloseup" && !isFreeModeEnabled && !gallerySelection && !controllerSelection && !pokerPickup
                      }
                      onPhotoSelect={openGalleryDetail}
                      onVhsSelect={openVhs}
                      onControllerSelect={openController}
                      onPokerCaseSelect={openPokerCase}
                    />
                  </Suspense>
                </SceneErrorBoundary>
              )}
            </SceneErrorBoundary>
          </Canvas>
        </div>
      </div>

      {isInitialSceneReady && (
        <button
          type="button"
          className="skip-link"
          ref={projectsTriggerRef}
          tabIndex={canApproachLandmark ? 0 : -1}
          aria-disabled={!canApproachLandmark}
          onClick={() => {
            if (canApproachLandmark) handleFocusClick("campfire");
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
            if (canApproachLandmark) handleFocusClick("billboard");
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
          About Me
        </button>
      )}

      {isInitialSceneReady && (
        <button
          type="button"
          className="skip-link"
          ref={chasing50ApproachRef}
          tabIndex={canApproachLandmark ? 0 : -1}
          aria-disabled={!canApproachLandmark}
          onClick={() => {
            if (canApproachLandmark) handleChasing50SignClick();
          }}
        >
          Chasing 50
        </button>
      )}

      {!isDetailDialogOpen && focusTarget !== "cabinDartboard" && (
        focusTarget === "overview" ? (
          <header
            className={`scene-brand ${reducedMotion ? "motion-reduced" : "anim-enter"}`}
            aria-label="Site title"
          >
            <h1>Ben Goulet</h1>
            <p>an interactive portfolio</p>
          </header>
        ) : (
          <button
            className="scene-back scene-back--island"
            ref={backToIslandRef}
            type="button"
            disabled={isTransitioning || isCabinExitTransitionPending}
            onClick={handleReturnClick}
          >
            <span aria-hidden="true">←</span> Back to island
          </button>
        )
      )}

      {timelineLandmark && (
        <div
          className="landmark-details"
          style={timelineLandmark === "Experience" && boardTimelineAnchor
            ? { "--timeline-reserve": `${boardTimelineAnchor.reserve}px` } as CSSProperties
            : undefined}
          role={timelineTitleId ? "dialog" : undefined}
          aria-modal={timelineTitleId ? true : undefined}
          aria-labelledby={timelineTitleId}
          onKeyDown={timelineTitleId
            ? (event) => handleOverlayKeyDown(event, selectedNote ? closeNoteDetail : closeExperienceDetail)
            : undefined}
        >
          {timelineTitleId && <OverlayFocusGuard start />}
          {projectSelection && selectedNote && (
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
          {experienceSelection && selectedExperience && (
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
          <LandmarkTimeline
            key={timelineLandmark}
            landmark={timelineLandmark}
            boardAnchor={timelineLandmark === "Experience" ? boardTimelineAnchor : null}
            activeId={projectSelection?.id ?? experienceSelection?.id}
            onSelect={timelineLandmark === "Projects" ? selectProject : selectExperience}
          />
          {timelineTitleId && <OverlayFocusGuard />}
        </div>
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

      {introductionDialog?.kind === "introduction" && (
        <IntroductionSpread origin={introductionDialog.origin} reducedMotion={reducedMotion} onClose={closeIntroductionDialog} />
      )}

      {introductionDialog?.kind === "resume" && (
        <HeldLuggageTag
          pickup={introductionDialog.pickup}
          closing={introductionDialog.closing}
          reducedMotion={reducedMotion}
          onClose={closeIntroductionDialog}
          onDismiss={dismissResume}
        />
      )}

      {showChasing50BookControl && chasing50Journal && (
        <Chasing50Journal
          origin={chasing50Journal.origin}
          reducedMotion={reducedMotion}
          onClose={closeChasing50Journal}
          onExploreMap={exploreChasing50Map}
        />
      )}

      {interactionState === "cabinCloseup" && controllerSelection && (
        <HeldController
          pickup={controllerSelection.pickup}
          closing={controllerSelection.closing}
          covered={gallerySelection !== null}
          reducedMotion={reducedMotion}
          onPlay={playControllerVideo}
          onClose={closeController}
          onDismiss={dismissController}
        />
      )}

      {interactionState === "cabinCloseup" && pokerPickup && (
        <HeldPokerCase pickup={pokerPickup} reducedMotion={reducedMotion} onDismiss={dismissPokerCase} />
      )}

      {interactionState === "cabinCloseup" && gallerySelection && selectedGalleryPhoto && (gallerySelection.vhs ? (
        <GalleryVhsViewer
          entry={selectedGalleryPhoto}
          pickup={gallerySelection.vhs}
          origin={gallerySelection.origin}
          closing={gallerySelection.closing}
          reducedMotion={reducedMotion}
          onClose={closeGalleryDetail}
          onDismiss={dismissGalleryDetail}
        />
      ) : (
        <GalleryViewer
          key={gallerySelection.id}
          entry={selectedGalleryPhoto}
          origin={gallerySelection.origin}
          closing={gallerySelection.closing}
          reducedMotion={reducedMotion}
          onClose={closeGalleryDetail}
          onDismiss={dismissGalleryDetail}
        />
      ))}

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
            <button className="scene-back" type="button" onClick={handleReturnClick}>
              <span aria-hidden="true">←</span> Back to gallery
            </button>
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
