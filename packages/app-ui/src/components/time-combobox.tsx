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
  /** Defaults to the formatted time. Search always matches the formatted time. */
  itemLabel?: (time: DateTime.Zoned) => ReactNode;
  trigger?: ComboboxTriggerProps;
  onBlur?: () => void;
}

/**
 * The current value is always the first option, also when it is not one of `items`. A typed
 * clock time ("5:12", "512", "5:12pm", "17:12") becomes an option at its first occurrence from
 * the first item on. Without am or pm, both are offered.
 */
export function TimeCombobox({
  value,
  onValueChange,
  items,
  itemLabel = formatTimeWithMinutes,
  trigger,
  onBlur,
}: TimeComboboxProps) {
  const [query, setQuery] = useState("");

  const first = items.at(0) ?? value;

  const typed = parseClockTimes(query).map((parts) => {
    const time = DateTime.setParts(first, {
      ...parts,
      second: 0,
      millisecond: 0,
    });

    return DateTime.isLessThan(time, first)
      ? DateTime.add(time, { days: 1 })
      : time;
  });

  const options = [value, ...typed, ...items].filter(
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
      isItemEqualToValue={DateTime.Equivalence}
      itemToStringLabel={formatTimeWithMinutes}
      filter={(time, search) =>
        typed.some((typedTime) => DateTime.Equivalence(typedTime, time)) ||
        formatTimeWithMinutes(time)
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

function parseClockTimes(
  text: string
): Array<{ hour: number; minute: number }> {
  const groups =
    /^(?<hour>\d{1,2})(?::?(?<minute>\d{2}))?\s*(?<meridiem>[ap])?\.?m?\.?$/u.exec(
      text.trim().toLowerCase()
    )?.groups;

  if (groups?.hour === undefined) {
    return [];
  }

  const hour = Number(groups.hour);
  const minute = Number(groups.minute ?? "0");
  const { meridiem } = groups;

  if (minute > 59) {
    return [];
  }

  if (meridiem !== undefined) {
    if (hour < 1 || hour > 12) {
      return [];
    }

    return [{ hour: (hour % 12) + (meridiem === "p" ? 12 : 0), minute }];
  }

  if (hour > 23) {
    return [];
  }

  return hour >= 1 && hour <= 12
    ? [
        { hour: hour % 12, minute },
        { hour: (hour % 12) + 12, minute },
      ]
    : [{ hour, minute }];
}
