export type SceneBundle = "overview" | "cabin";

type SceneLoadingOverlayProps = {
  bundle: SceneBundle;
  solid?: boolean;
  failure?: "failed" | "timeout";
  progress?: {
    percent: number;
    loaded: number;
    total: number;
  };
};

export function SceneLoadingOverlay({
  bundle,
  solid = false,
  failure,
  progress,
}: SceneLoadingOverlayProps) {
  return (
    <div
      className={solid ? "scene-loading-overlay scene-loading-overlay--solid" : "scene-loading-overlay"}
      role="status"
      aria-live="polite"
    >
      <div className="scene-loading-card">
        <p className="scene-loading-label">
          {bundle === "cabin" ? "Entering the cabin" : "Preparing the trail"}
        </p>
        {failure ? (
          <>
            <p className="scene-loading-status" role="alert">
              {failure === "failed"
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
        ) : progress ? (
          <>
            <div
              className="scene-loading-progress"
              role="progressbar"
              aria-label={`${bundle} bundle progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
            >
              <span style={{ width: `${progress.percent}%` }} />
            </div>
            <p className="scene-loading-status">
              <span className="scene-loading-percentage">{progress.percent}%</span>{" "}
              {progress.total > 0
                ? `${progress.loaded} / ${progress.total} trail assets`
                : bundle === "cabin"
                  ? "Resolving cabin resources"
                  : "Resolving trail resources"}
            </p>
          </>
        ) : (
          <div className="scene-loading-progress scene-loading-progress--indeterminate" role="progressbar" aria-label="Preparing the Gallery cabin">
            <span />
          </div>
        )}
      </div>
    </div>
  );
}
