import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { makeTimeFormat } from "#lib/date-time-format.ts";

export function useTimeFormat() {
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);

  return makeTimeFormat(clockFormat);
}
