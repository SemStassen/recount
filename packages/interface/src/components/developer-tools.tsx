import { Button } from "@recount/ui/button";
import { colorVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { devtoolsEventClient } from "@tanstack/devtools-client";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useEffect, useState } from "react";
import { scan, setOptions } from "react-scan";

export function DeveloperTools() {
  const [scanEnabled, setScanEnabled] = useState(false);

  useEffect(() => {
    if (scanEnabled) {
      scan({ showToolbar: false });
    }

    // Apply after startup so the toggle takes precedence over saved options.
    setOptions({ enabled: scanEnabled, showToolbar: false });

    return () => {
      setOptions({ enabled: false, showToolbar: false });
    };
  }, [scanEnabled]);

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
          variant={scanEnabled ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={scanEnabled}
          onClick={() => {
            setScanEnabled((enabled) => !enabled);
          }}
        >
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
