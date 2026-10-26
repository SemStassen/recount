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

import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";

/** The picker owns its options, their labels and its query. A time picker always has a time. */
type OwnedComboboxProps =
  | "items"
  | "filteredItems"
  | "filter"
  | "itemToStringLabel"
  | "itemToStringValue"
  | "isItemEqualToValue"
  | "inputValue"
  | "defaultInputValue"
  | "onInputValueChange"
  | "multiple"
  | "children"
  | "value"
  | "defaultValue"
  | "onValueChange";

export interface TimeComboboxProps extends Omit<
  ComboboxProps<DateTime.Zoned>,
  OwnedComboboxProps
> {
  value: DateTime.Zoned;
  onValueChange: (time: DateTime.Zoned) => void;
  /** The options before anything is typed. */
  items: ReadonlyArray<DateTime.Zoned>;
  /** The options for typed text. They show in time order. */
  itemsForQuery: (text: string) => ReadonlyArray<DateTime.Zoned>;
  /** Defaults to the formatted time. */
  itemLabel?: (time: DateTime.Zoned) => ReactNode;
  trigger?: ComboboxTriggerProps;
  onBlur?: () => void;
}

/** Before anything is typed, the current value is the first option, also when it is not one of `items`. */
export function TimeCombobox({
  value,
  onValueChange,
  items,
  itemsForQuery,
  itemLabel = formatTimeWithMinutes,
  trigger,
  onBlur,
  ...props
}: TimeComboboxProps) {
  const [query, setQuery] = useState("");

  const options =
    query.trim() === ""
      ? [value, ...items]
      : itemsForQuery(query).toSorted(DateTime.Order);

  return (
    <Combobox
      autoHighlight={true}
      {...props}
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
      isItemEqualToValue={DateTime.Equivalence}
      itemToStringLabel={formatTimeWithMinutes}
      filter={null}
    >
      <ComboboxTrigger {...trigger}>
        <ComboboxValue />
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInput onBlur={onBlur} />
        <ComboboxEmpty>No results found</ComboboxEmpty>
        <ComboboxList>
          {(time: DateTime.Zoned) => (
            <ComboboxItem key={DateTime.toEpochMillis(time)} value={time}>
              {itemLabel(time)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
