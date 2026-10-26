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
 * The current value is the first option, also when it is not one of `items`. Text that
 * reads as a clock time ("5", "50", "512", "5:12pm", "17:12") shows only that time, at its first
 * occurrence from the first item on, as an option even when it is not one of `items`. Without am
 * or pm, both are offered.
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

interface ClockTime {
  hour: number;
  minute: number;
}

function parseClockTimes(text: string): Array<ClockTime> {
  const groups =
    /^(?<clock>\d{1,2}(?::\d{0,2})?|\d{3,4})\s*(?<meridiem>[ap])?\.?m?\.?$/u.exec(
      text.trim().toLowerCase()
    )?.groups;

  if (groups?.clock === undefined) {
    return [];
  }

  const { hour, minute } = splitClock(groups.clock);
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

/**
 * Reads unfinished input as the earliest time it can still become: "5:3" and "53" are 5:30, "50"
 * is 5:00. Two digits are an hour while they can be one, so "12" is 12:00 and "123" is 1:23.
 */
function splitClock(clock: string): ClockTime {
  if (clock.includes(":")) {
    const [hour = "", minute = ""] = clock.split(":");

    return { hour: Number(hour), minute: Number(minute.padEnd(2, "0")) };
  }

  if (clock.length <= 2 && Number(clock) <= 23) {
    return { hour: Number(clock), minute: 0 };
  }

  const hourLength = clock.length === 4 ? 2 : 1;

  return {
    hour: Number(clock.slice(0, hourLength)),
    minute: Number(clock.slice(hourLength).padEnd(2, "0")),
  };
}
