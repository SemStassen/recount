import { Button } from "@recount/ui/button";
import { motionTransitions } from "@recount/ui/motion";
import { StatusDot } from "@recount/ui/status-dot";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { devtoolsEventClient } from "@tanstack/devtools-client";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { scan, setOptions } from "react-scan";

import { AnimationSpeedMenu } from "./animation-speed-menu.tsx";
import { ClockMenu } from "./clock-menu.tsx";

export function DeveloperTools({ children }: { readonly children: ReactNode }) {
  const [scanEnabled, setScanEnabled] = useState(false);
  const [animationSpeed, setAnimationSpeed] = useState(1);

  // StyleX durations are compile-time constants, so CSS transitions and
  // animations are slowed through their Web Animations playback rate instead.
  useEffect(() => {
    const applyAnimationSpeed = () => {
      for (const animation of document.getAnimations()) {
        // `motion` animations are slowed through MotionConfig below.
        if (
          animation instanceof CSSTransition ||
          animation instanceof CSSAnimation
        ) {
          animation.playbackRate = animationSpeed;
        }
      }
    };

    applyAnimationSpeed();
    document.addEventListener("transitionrun", applyAnimationSpeed);
    document.addEventListener("animationstart", applyAnimationSpeed);

    return () => {
      document.removeEventListener("transitionrun", applyAnimationSpeed);
      document.removeEventListener("animationstart", applyAnimationSpeed);
    };
  }, [animationSpeed]);

  const handleScanToggle = () => {
    const isScanEnabled = !scanEnabled;

    scan({
      enabled: isScanEnabled,
      showToolbar: isScanEnabled,
      // Desktop's CSP disallows blob workers; draw on the main thread instead.
      useOffscreenCanvasWorker: false,
    });

    // Startup restores saved options; apply the requested pause state afterwards.
    setOptions({ enabled: isScanEnabled });
    setScanEnabled(isScanEnabled);
  };

  return (
    <>
      <MotionConfig
        transition={{
          ...motionTransitions.standard,
          duration: motionTransitions.standard.duration / animationSpeed,
        }}
      >
        {children}
      </MotionConfig>
      <div {...stylex.props(styles.root)}>
        <ClockMenu />
        <AnimationSpeedMenu
          speed={animationSpeed}
          onSpeedChange={setAnimationSpeed}
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            devtoolsEventClient.emit("trigger-toggled", { isOpen: true });
          }}
        >
          Tanstack
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={scanEnabled}
          onClick={handleScanToggle}
        >
          <StatusDot state={scanEnabled ? "success" : "destructive"} />
          React Scan
        </Button>
      </div>
      <TanStackDevtools
        config={{
          triggerHidden: true,
        }}
        plugins={[
          {
            name: "Tanstack Router",
            render: <TanStackRouterDevtoolsPanel />,
          },
          {
            name: "Tanstack Form",
            render: <FormDevtoolsPanel />,
          },
        ]}
      />
    </>
  );
}

const styles = stylex.create({
  root: {
    paddingInline: $spacing[4],
    backgroundColor: $color.muted,
  },
});
