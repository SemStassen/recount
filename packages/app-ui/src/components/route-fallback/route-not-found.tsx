import { Button } from "@recount/ui/button";
import { Link } from "@tanstack/react-router";

import { AppEmptyState } from "../app-empty-state.tsx";
import { RouteFallback } from "./route-fallback.tsx";

export function RouteNotFound() {
  return (
    <RouteFallback>
      <AppEmptyState
        title="Page not found"
        description="This page doesn't exist or was deleted."
        actions={
          <Button render={<Link to="/" />} nativeButton={false}>
            Go home
          </Button>
        }
      />
    </RouteFallback>
  );
}
