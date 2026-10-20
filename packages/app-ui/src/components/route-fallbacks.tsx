import { Button } from "@recount/ui/button";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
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

export function RoutePending() {
  return (
    <div aria-busy="true" {...stylex.props(styles.root)}>
      <Spinner />
      <span {...stylex.props(a11yStyles.visuallyHidden)}>Loading</span>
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
