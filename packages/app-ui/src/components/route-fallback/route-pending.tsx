import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import * as stylex from "@stylexjs/stylex";

import { RouteFallback } from "./route-fallback.tsx";

export function RoutePending() {
  return (
    <RouteFallback aria-busy="true">
      <Spinner />
      <span {...stylex.props(a11yStyles.visuallyHidden)}>Loading</span>
    </RouteFallback>
  );
}
