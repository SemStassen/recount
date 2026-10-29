import type { ComboboxProps, ComboboxTriggerProps } from "@recount/ui/combobox";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@recount/ui/combobox";
import { DateTime } from "effect";
import { useState } from "react";
import type { ReactNode } from "react";

import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";

export interface TimeComboboxProps extends Pick<
  ComboboxProps<DateTime.Zoned>,
  "disabled" | "onOpenChange"
> {
  value: DateTime.Zoned;
  onValueChange: (time: DateTime.Zoned) => void;
  /** The options before anything is typed. */
  items: ReadonlyArray<DateTime.Zoned>;
  /** The options for typed text. They show in time order. */
  itemsForQuery: (query: string) => ReadonlyArray<DateTime.Zoned>;
  /** Defaults to the formatted time. */
  itemLabel?: (time: DateTime.Zoned) => ReactNode;
  trigger?: ComboboxTriggerProps;
}

/** Before anything is typed, the current value is the first option, also when it is not one of `items`. */
export function TimeCombobox({
  value,
  onValueChange,
  items,
  itemsForQuery,
  itemLabel,
  trigger,
  disabled,
  onOpenChange,
}: TimeComboboxProps) {
  const { clockFormat } = useQuerySuspense(getUserPreferencesQuery);
  const [query, setQuery] = useState("");

  const formatTime = (time: DateTime.Zoned) =>
    formatTimeWithMinutes(time, clockFormat);

  const label = itemLabel ?? formatTime;

  const options =
    query.trim() === ""
      ? [value, ...items]
      : itemsForQuery(query).toSorted(DateTime.Order);

  return (
    <Combobox
      items={options.filter(
        (time, index) =>
          options.findIndex((other) => DateTime.Equivalence(other, time)) ===
          index
      )}
      value={value}
      onValueChange={(time) => {
        if (time !== null) {
          onValueChange(time);
        }
      }}
      onInputValueChange={setQuery}
      onOpenChange={onOpenChange}
      autoHighlight={true}
      isItemEqualToValue={DateTime.Equivalence}
      itemToStringLabel={formatTime}
      filter={null}
      disabled={disabled}
    >
      <ComboboxTrigger {...trigger}>
        <ComboboxValue />
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInput />
        <ComboboxEmpty>No results found</ComboboxEmpty>
        <ComboboxList>
          {(time: DateTime.Zoned) => (
            <ComboboxItem key={DateTime.toEpochMillis(time)} value={time}>
              {label(time)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
