import type { ComboboxTriggerProps } from "@recount/ui/combobox";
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
import type { ReactNode } from "react";

import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";

interface TimeComboboxItem {
  time: DateTime.Zoned;
  /** Defaults to the formatted time. Search always matches the formatted time. */
  label?: ReactNode;
}

export interface TimeComboboxProps {
  value: DateTime.Zoned;
  onValueChange: (time: DateTime.Zoned) => void;
  items: ReadonlyArray<TimeComboboxItem>;
  trigger?: ComboboxTriggerProps;
  onBlur?: () => void;
}

/** The current value is always the first option, also when it is not one of `items`. */
export function TimeCombobox({
  value,
  onValueChange,
  items,
  trigger,
  onBlur,
}: TimeComboboxProps) {
  const selected: TimeComboboxItem = { time: value };

  return (
    <Combobox
      items={[
        selected,
        ...items.filter((item) => !DateTime.Equivalence(item.time, value)),
      ]}
      value={selected}
      onValueChange={(item) => {
        if (item !== null) {
          onValueChange(item.time);
        }
      }}
      itemToStringLabel={(item) => formatTimeWithMinutes(item.time)}
    >
      <ComboboxTrigger {...trigger}>
        <ComboboxValue />
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInput onBlur={onBlur} />
        <ComboboxEmpty>No results found</ComboboxEmpty>
        <ComboboxList>
          {(item: TimeComboboxItem) => (
            <ComboboxItem key={DateTime.toEpochMillis(item.time)} value={item}>
              {item.label ?? formatTimeWithMinutes(item.time)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
