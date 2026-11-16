import { Button } from "@recount/ui/button";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Cause } from "effect";

import { sharedFailureMessage } from "#lib/failure-message.ts";

import { AppEmptyState } from "../app-empty-state.tsx";
import { RouteFallback } from "./route-fallback.tsx";

// A route shows its first failed read here, so the same rule decides what is reported.
export function RouteError({ error }: ErrorComponentProps) {
  return (
    <RouteFallback>
      <AppEmptyState
        title="Couldn't load this page"
        description={sharedFailureMessage(Cause.fail(error))}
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
