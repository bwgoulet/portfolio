"use client";

import { Component, type ReactNode, useEffect, useState } from "react";
import { AdventureScene } from "./scene/AdventureScene";
import { SceneLoadingOverlay } from "./scene/SceneLoadingOverlay";

class SceneErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? (
      <main id="scene-controls" tabIndex={-1}>
        <SceneLoadingOverlay bundle="overview" solid failure="failed" />
      </main>
    ) : this.props.children;
  }
}

export function PortfolioView() {
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <div className="portfolio-view portfolio-view--scene">
      <a className="skip-link" href="#scene-controls">Skip to content</a>
      {hasMounted ? (
        <SceneErrorBoundary>
          <AdventureScene />
        </SceneErrorBoundary>
      ) : (
        <main id="scene-controls" tabIndex={-1}>
          <noscript>Enable JavaScript to explore the 3D island.</noscript>
        </main>
      )}
    </div>
  );
}
