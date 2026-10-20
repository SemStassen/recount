import { $duration } from "@recount/ui/tokens.stylex";
import type { Transition } from "motion/react";

/** Converts a CSS duration token such as `300ms` into the seconds `motion` expects. */
function toSeconds(duration: `${number}ms`) {
  return Number(duration.slice(0, -"ms".length)) / 1000;
}

/** Transitions for the `motion` package, derived from the CSS motion tokens. */
export const motionTransitions = {
  /** `$duration.normal`, settling without overshoot. */
  standard: {
    type: "spring",
    duration: toSeconds($duration.normal),
    bounce: 0,
  },
} satisfies Record<string, Transition>;
