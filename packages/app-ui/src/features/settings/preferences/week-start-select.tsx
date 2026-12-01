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

import {
  getUserPreferencesQuery,
  updateUserPreferencesMutation,
} from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { weekdayIndex } from "#lib/date-time.ts";
import { showExitToast } from "#runtime/action-services.ts";

const weekStartItems = Weekday.literals.map((weekday) => ({
  // 4 January 1970 was a Sunday.
  label: DateTime.format(
    DateTime.makeUnsafe(Date.UTC(1970, 0, 4 + weekdayIndex[weekday])),
    { weekday: "long", timeZone: "UTC" }
  ),
  value: weekday,
}));

export function WeekStartSelect() {
  const runEffect = useRunEffect();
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
                updateUserPreferencesMutation({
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
