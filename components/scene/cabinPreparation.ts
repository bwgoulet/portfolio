import { Mesh, PerspectiveCamera, Scene, Texture, WebGLRenderTarget, type Group, type WebGLRenderer } from "three";
import { CAMERA_PRESETS } from "@/config/sceneConfig";

export function scheduleCabinWork(work: () => void) {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(work, { timeout: 500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(work, 32);
  return () => window.clearTimeout(id);
}

export function prepareCabinRendering({ renderer, scene, camera, cabin, island, lights, onReady, onError }: {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  cabin: Group;
  island: Group;
  lights: Group;
  onReady: () => void;
  onError: (error: unknown) => void;
}) {
  const previewCamera = camera.clone();
  const preset = CAMERA_PRESETS.cabinInterior;
  previewCamera.position.set(...preset.position);
  previewCamera.fov = preset.fov;
  previewCamera.lookAt(...preset.lookAt);
  previewCamera.updateProjectionMatrix();
  previewCamera.updateMatrixWorld();

  // Compile against the shared lights without including the island's materials
  // or counting the cabin's own lights twice.
  const lighting = new Scene();
  lighting.fog = scene.fog;
  lighting.add(lights.clone());
  const target = new WebGLRenderTarget(16, 16);
  const textures = new Set<Texture>();
  cabin.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value);
      }
    }
  });

  let cancelled = false;
  let cancelWork: (() => void) | undefined;

  function next(work: () => void) {
    if (cancelled) return;
    cancelWork = scheduleCabinWork(() => {
      try {
        work();
      } catch (error) {
        onError(error);
      }
    });
  }

  function withCabin(renderTarget: WebGLRenderTarget | null, work: () => void) {
    const previousTarget = renderer.getRenderTarget();
    const wasVisible = cabin.visible;
    const wasIslandVisible = island.visible;
    try {
      cabin.visible = true;
      island.visible = false;
      renderer.setRenderTarget(renderTarget);
      work();
    } finally {
      renderer.setRenderTarget(previousTarget);
      cabin.visible = wasVisible;
      island.visible = wasIslandVisible;
    }
  }

  function compile(renderTarget: WebGLRenderTarget | null, done: () => void) {
    withCabin(renderTarget, () => {
      void renderer.compileAsync(cabin, previewCamera, lighting).then(() => {
        next(done);
      }, (error: unknown) => {
        if (!cancelled) onError(error);
      });
    });
  }

  const uploads = textures.values();
  function upload() {
    const texture = uploads.next();
    if (!texture.done) {
      renderer.initTexture(texture.value);
      next(upload);
      return;
    }

    // The offscreen draw initializes geometry buffers and the room's shadow
    // maps. The default framebuffer has its own color-space and tone mapping shaders.
    compile(target, () => {
      withCabin(target, () => renderer.render(scene, previewCamera));
      target.dispose();
      next(() => compile(null, onReady));
    });
  }

  next(upload);
  return () => {
    cancelled = true;
    cancelWork?.();
    target.dispose();
  };
}
