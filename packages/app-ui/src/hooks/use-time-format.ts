import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { makeTimeFormat } from "#lib/date-time-format.ts";

import { useQuerySuspense } from "./use-query-suspense.ts";

export function useTimeFormat() {
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);

  return makeTimeFormat(clockFormat);
}
