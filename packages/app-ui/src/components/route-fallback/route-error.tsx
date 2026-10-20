import { Button } from "@recount/ui/button";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";

import { AppEmptyState } from "../app-empty-state.tsx";
import { RouteFallback } from "./route-fallback.tsx";

export function RouteError({ error }: ErrorComponentProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <RouteFallback>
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
    </RouteFallback>
  );
}
