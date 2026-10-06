import { Button } from "@recount/ui/button";
import { StatusDot } from "@recount/ui/status-dot";
import { colorVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { devtoolsEventClient } from "@tanstack/devtools-client";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useRef, useState } from "react";
import { scan, setOptions } from "react-scan";

export function DeveloperTools() {
  const [scanEnabled, setScanEnabled] = useState(false);
  const isScanInitialized = useRef(false);

  const handleScanToggle = () => {
    const isScanEnabled = !scanEnabled;

    if (!isScanInitialized.current) {
      scan({
        enabled: isScanEnabled,
        showToolbar: isScanEnabled,
        // Desktop's CSP disallows blob workers; draw on the main thread instead.
        useOffscreenCanvasWorker: false,
      });
      isScanInitialized.current = true;
    }

    // Startup restores saved options; apply the requested pause state afterwards.
    setOptions({
      enabled: isScanEnabled,
      showToolbar: isScanEnabled,
    });
    setScanEnabled(isScanEnabled);
  };

  return (
    <>
      <div {...stylex.props(styles.root)}>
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
    paddingInline: spacingVars[4],
    backgroundColor: colorVars.muted,
  },
});
