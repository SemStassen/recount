import { Button } from "@recount/ui/button";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { AppEmptyState } from "./app-empty-state.tsx";

export function RouteNotFound() {
  return (
    <div {...stylex.props(styles.root)}>
      <AppEmptyState
        title="Page not found"
        description="This page doesn't exist or was deleted."
        actions={
          <Button render={<Link to="/" />} nativeButton={false}>
            Go home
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
