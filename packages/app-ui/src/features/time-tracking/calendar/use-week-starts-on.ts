import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/workspace-atoms.ts";

/** The weekday the week view starts on, as the person chose it. */
export function useWeekStartsOn() {
  return useQuerySuspense(getUserPreferencesQuery).weekStartsOn;
}
