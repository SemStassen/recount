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

import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import {
  getUserPreferencesQuery,
  updateUserPreferencesRequest,
} from "#atoms/user-preferences.ts";
import { useRunUserEffect } from "#runtime/use-run-effect.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const clockFormatItems: ReadonlyArray<{ label: string; value: ClockFormat }> = [
  { label: "12-hour", value: "12h" },
  { label: "24-hour", value: "24h" },
];

export function ClockFormatSelect() {
  const [runEffect] = useRunUserEffect();
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);

  return (
    <Select
      items={clockFormatItems}
      value={clockFormat}
      onValueChange={(value) => {
        if (value !== null) {
          void runEffect(
            withExitToast(
              updateUserPreferencesRequest({
                patch: { clockFormat: value },
              }),
              { failure: "Couldn't change your time format" }
            )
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
