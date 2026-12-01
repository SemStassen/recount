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
import { Effect } from "effect";

import {
  getUserPreferencesQuery,
  updateUserPreferencesMutation,
} from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { showExitToast } from "#runtime/action-services.ts";

const clockFormatItems: ReadonlyArray<{ label: string; value: ClockFormat }> = [
  { label: "12-hour", value: "12h" },
  { label: "24-hour", value: "24h" },
];

export function ClockFormatSelect() {
  const runEffect = useRunEffect();
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);

  return (
    <Select
      items={clockFormatItems}
      value={clockFormat}
      onValueChange={(value) => {
        if (value !== null) {
          void runEffect(
            Effect.gen(function* () {
              const exit = yield* Effect.exit(
                updateUserPreferencesMutation({
                  patch: { clockFormat: value },
                })
              );

              yield* showExitToast(exit, {
                failure: "Couldn't change your time format",
              });
            })
          );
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
