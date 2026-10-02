import { Button } from "@recount/ui/button";
import { colorVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { devtoolsEventClient } from "@tanstack/devtools-client";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";

export function DeveloperTools() {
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
