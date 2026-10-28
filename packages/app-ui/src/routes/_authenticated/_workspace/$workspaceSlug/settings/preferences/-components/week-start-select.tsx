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
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Exit } from "effect";

import {
  getUserPreferencesQuery,
  updateUserPreferencesMutation,
} from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { weekdayIndex } from "#lib/utils/date-time.ts";

const weekStartItems = Weekday.literals.map((weekday) => ({
  // 4 January 1970 was a Sunday.
  label: DateTime.format(
    DateTime.makeUnsafe(Date.UTC(1970, 0, 4 + weekdayIndex[weekday])),
    { weekday: "long", timeZone: "UTC" }
  ),
  value: weekday,
}));

export function WeekStartSelect() {
  const toastManager = useToastManager();
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const updatePreferences = useAtomSet(updateUserPreferencesMutation, {
    mode: "promiseExit",
  });

  const handleChange = async (value: Weekday) => {
    const exit = await updatePreferences({ weekStartsOn: value });

    if (Exit.isFailure(exit)) {
      toastManager.add({
        type: "error",
        title: "Couldn't change your week start",
        description: failureMessage(exit.cause, {}),
      });
    }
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
