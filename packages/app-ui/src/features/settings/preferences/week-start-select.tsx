import { Weekday } from "@recount/kernel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { DateTime, Effect } from "effect";

import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import {
  getUserPreferencesQuery,
  updateUserPreferencesRequest,
} from "#atoms/user-preferences.ts";
import { weekdayIndex } from "#lib/date-time.ts";
import { showExitToast } from "#runtime/ui-services.ts";
import { useRunUserEffect } from "#runtime/use-run-effect.ts";

const weekStartItems = Weekday.literals.map((weekday) => ({
  // 4 January 1970 was a Sunday.
  label: DateTime.format(
    DateTime.makeUnsafe(Date.UTC(1970, 0, 4 + weekdayIndex[weekday])),
    { weekday: "long", timeZone: "UTC" }
  ),
  value: weekday,
}));

export function WeekStartSelect() {
  const runEffect = useRunUserEffect();
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  return (
    <Select
      items={weekStartItems}
      value={weekStartsOn}
      onValueChange={(value) => {
        if (value !== null) {
          void runEffect(
            Effect.gen(function* () {
              const exit = yield* Effect.exit(
                updateUserPreferencesRequest({
                  patch: { weekStartsOn: value },
                })
              );

              yield* showExitToast(exit, {
                failure: "Couldn't change your week start",
              });
            })
          );
        }
      }}
    >
      <SelectTrigger aria-label="Week starts on">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {weekStartItems.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
