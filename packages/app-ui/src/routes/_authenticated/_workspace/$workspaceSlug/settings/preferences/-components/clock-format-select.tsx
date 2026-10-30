import { useAtomSet } from "@effect/atom-react";
import type { ClockFormat } from "@recount/kernel";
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
import { Exit } from "effect";

import {
  getUserPreferencesQuery,
  updateUserPreferencesMutation,
} from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { failureMessage } from "#lib/failure-message.ts";

const clockFormatItems: ReadonlyArray<{ label: string; value: ClockFormat }> = [
  { label: "12-hour", value: "12h" },
  { label: "24-hour", value: "24h" },
];

export function ClockFormatSelect() {
  const toastManager = useToastManager();
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);

  const updatePreferences = useAtomSet(updateUserPreferencesMutation, {
    mode: "promiseExit",
  });

  const handleChange = async (value: ClockFormat) => {
    const exit = await updatePreferences({ clockFormat: value });

    if (Exit.isFailure(exit)) {
      toastManager.add({
        type: "error",
        title: "Couldn't change your time format",
        description: failureMessage(exit.cause, {}),
      });
    }
  };

  return (
    <Select
      items={clockFormatItems}
      value={clockFormat}
      onValueChange={(value) => {
        if (value !== null) {
          void handleChange(value);
        }
      }}
    >
      <SelectTrigger aria-label="Time format">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {clockFormatItems.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
