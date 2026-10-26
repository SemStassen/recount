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
import { useState } from "react";
import type { ReactNode } from "react";

import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";

export interface TimeComboboxProps {
  value: DateTime.Zoned;
  onValueChange: (time: DateTime.Zoned) => void;
  items: ReadonlyArray<DateTime.Zoned>;
  /**
   * Times that the typed text stands for. When it returns any, only those are shown, also when
   * they are not in `items`. Otherwise the text filters `items` by their formatted time.
   */
  suggest: (text: string) => ReadonlyArray<DateTime.Zoned>;
  /** Defaults to the formatted time. */
  itemLabel?: (time: DateTime.Zoned) => ReactNode;
  trigger?: ComboboxTriggerProps;
  onBlur?: () => void;
}

/** The current value is the first option, also when it is not one of `items`. */
export function TimeCombobox({
  value,
  onValueChange,
  items,
  suggest,
  itemLabel = formatTimeWithMinutes,
  trigger,
  onBlur,
}: TimeComboboxProps) {
  const [query, setQuery] = useState("");

  const typed = suggest(query);

  const options = [...typed, value, ...items].filter(
    (time, index, times) =>
      times.findIndex((other) => DateTime.Equivalence(other, time)) === index
  );

  return (
    <Combobox
      items={options}
      value={value}
      onValueChange={(time) => {
        if (time !== null) {
          onValueChange(time);
        }
      }}
      onInputValueChange={setQuery}
      autoHighlight={true}
      isItemEqualToValue={DateTime.Equivalence}
      itemToStringLabel={formatTimeWithMinutes}
      filter={(time, search) =>
        typed.length > 0
          ? typed.some((typedTime) => DateTime.Equivalence(typedTime, time))
          : formatTimeWithMinutes(time)
              .toLowerCase()
              .includes(search.trim().toLowerCase())
      }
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
