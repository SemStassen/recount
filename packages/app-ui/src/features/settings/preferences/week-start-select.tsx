import { useAtomSet } from "@effect/atom-react";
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
import { DateTime } from "effect";

import {
  getUserPreferencesQuery,
  updateUserPreferencesMutation,
} from "#atoms/user-preferences.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { weekdayIndex } from "#lib/date-time.ts";

const weekStartItems = Weekday.literals.map((weekday) => ({
  // 4 January 1970 was a Sunday.
  label: DateTime.format(
    DateTime.makeUnsafe(Date.UTC(1970, 0, 4 + weekdayIndex[weekday])),
    { weekday: "long", timeZone: "UTC" }
  ),
  value: weekday,
}));

export function WeekStartSelect() {
  const exitToast = useExitToast();
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const updatePreferences = useAtomSet(updateUserPreferencesMutation, {
    mode: "promiseExit",
  });

  const handleChange = async (value: Weekday) => {
    const exit = await updatePreferences({
      input: { patch: { weekStartsOn: value } },
    });

    exitToast(exit, { failure: "Couldn't change your week start" });
  };

  return (
    <Select
      items={weekStartItems}
      value={weekStartsOn}
      onValueChange={(value) => {
        if (value !== null) {
          void handleChange(value);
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
