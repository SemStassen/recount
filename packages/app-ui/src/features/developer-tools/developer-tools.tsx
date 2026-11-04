import { Button } from "@recount/ui/button";
import { StatusDot } from "@recount/ui/status-dot";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { devtoolsEventClient } from "@tanstack/devtools-client";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useState } from "react";
import { scan, setOptions } from "react-scan";

import { AnimationSpeedMenu } from "./animation-speed-menu.tsx";
import { ClockMenu } from "./clock-menu.tsx";
import { RoleMenu } from "./role-menu.tsx";

// Previews run production builds, where the TanStack devtools build step and event client remove
// themselves, so they stay in local development.
// oxlint-disable-next-line recount/no-direct-env -- Keep Vite's compile-time flag so preview builds eliminate the TanStack devtools.
const hasTanStackDevtools = import.meta.env.DEV;

const styles = stylex.create({
  root: {
    paddingInline: $spacing[4],
    backgroundColor: $color.muted,
  },
});

export function DeveloperTools() {
  const [scanEnabled, setScanEnabled] = useState(false);

  const handleScanToggle = () => {
    const isScanEnabled = !scanEnabled;

    scan({
      enabled: isScanEnabled,
      showToolbar: isScanEnabled,
      // Desktop's CSP blocks blob workers, so draw on the main thread.
      useOffscreenCanvasWorker: false,
      // Previews ship production React builds.
      dangerouslyForceRunInProduction: true,
    });

    // Startup restores saved options. Apply the requested pause state after that.
    setOptions({ enabled: isScanEnabled });
    setScanEnabled(isScanEnabled);
  };

  return (
    <>
      <div {...stylex.props(styles.root)}>
        <ClockMenu />
        <AnimationSpeedMenu />
        <RoleMenu />
        {hasTanStackDevtools && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              devtoolsEventClient.emit("trigger-toggled", { isOpen: true });
            }}
          >
            Tanstack
          </Button>
        )}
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
      {hasTanStackDevtools && (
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
      )}
    </>
  );
}
