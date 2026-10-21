import { PendingIndicator } from "../pending-indicator.tsx";
import { RouteFallback } from "./route-fallback.tsx";

export function RoutePending() {
  return (
    <RouteFallback aria-busy="true">
      <PendingIndicator />
    </RouteFallback>
  );
}
