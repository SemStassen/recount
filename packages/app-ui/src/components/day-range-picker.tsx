import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import { FieldControl } from "@recount/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@recount/ui/popover";
import { useState } from "react";

import { formatDayRange } from "#lib/date-time-format.ts";
import type { DayRange } from "#lib/date-time-format.ts";
import { dayToUtcDate, utcDateToDay } from "#lib/date-time.ts";

export interface DayRangePickerProps {
  value: DayRange;
  onValueChange: (value: DayRange) => void;
  onOpenChange?: (isOpen: boolean) => void;
}

export function DayRangePicker({
  value,
  onValueChange,
  onOpenChange,
}: DayRangePickerProps) {
  // The first click of a new range, until the second click ends it.
  const [rangeStart, setRangeStart] = useState<Date | null>(null);

  return (
    <Popover
      onOpenChange={(isOpen) => {
        setRangeStart(null);
        onOpenChange?.(isOpen);
      }}
    >
      <FieldControl
        value={`${value.firstDay}/${value.lastDay}`}
        render={
          <PopoverTrigger
            render={
              <Button type="button" variant="outline">
                {formatDayRange(value)}
              </Button>
            }
          />
        }
      />
      <PopoverContent align="start">
        <Calendar
          autoFocus={true}
          mode="range"
          required={true}
          resetOnSelect={true}
          selected={
            rangeStart === null
              ? {
                  from: dayToUtcDate(value.firstDay),
                  to: dayToUtcDate(value.lastDay),
                }
              : { from: rangeStart, to: undefined }
          }
          defaultMonth={dayToUtcDate(value.firstDay)}
          timeZone="UTC"
          onSelect={(range) => {
            if (range.from === undefined) {
              return;
            }

            setRangeStart(range.to === undefined ? range.from : null);
            onValueChange({
              firstDay: utcDateToDay(range.from),
              lastDay: utcDateToDay(range.to ?? range.from),
            });
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
