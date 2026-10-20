import { Button } from "@recount/ui/button";
import * as stylex from "@stylexjs/stylex";
import type { ErrorComponentProps } from "@tanstack/react-router";

import { AppEmptyState } from "./app-empty-state.tsx";

export function RouteError({ error }: ErrorComponentProps) {
  console.error(error);

  return (
    <div {...stylex.props(styles.root)}>
      <AppEmptyState
        title="Something went wrong"
        description="Reload to try again."
        actions={
          <Button
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload
          </Button>
        }
      />
    </div>
  );
}

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
    flexGrow: 1,
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
});
