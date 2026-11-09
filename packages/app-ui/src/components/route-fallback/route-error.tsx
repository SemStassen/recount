import { Button } from "@recount/ui/button";

import { AppEmptyState } from "../app-empty-state.tsx";
import { RouteFallback } from "./route-fallback.tsx";

export function RouteError() {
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
