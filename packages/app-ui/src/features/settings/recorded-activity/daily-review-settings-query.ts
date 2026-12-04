import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import type { DailyReview } from "#host/daily-review.ts";

export const dailyReviewSettingsQuery = Atom.family((operations: DailyReview) =>
  Atom.make(operations.getSettings.pipe(Effect.tapDefect(Effect.logError)))
);
