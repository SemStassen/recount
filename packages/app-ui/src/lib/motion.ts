import type { Transition } from "motion/react";

/**
 * Transitions for the `motion` package. They mirror the `$duration` and
 * `$easing` tokens, which only exist in CSS.
 */
export const motionTransitions = {
  /** Matches `$duration.normal` with a settle and no overshoot. */
  standard: { type: "spring", duration: 0.3, bounce: 0 },
} satisfies Record<string, Transition>;
