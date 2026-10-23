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
import { useQuerySuspense } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { effectWeekdayNumbers } from "#lib/utils/date-time.ts";

const ITEMS = Weekday.literals.map((weekday) => ({
  // 4 January 1970 was a Sunday.
  label: DateTime.format(
    DateTime.makeUnsafe(Date.UTC(1970, 0, 4 + effectWeekdayNumbers[weekday])),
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
      items={ITEMS}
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
        {ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
