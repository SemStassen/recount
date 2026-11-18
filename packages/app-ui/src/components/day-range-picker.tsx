import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import { FieldControl } from "@recount/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@recount/ui/popover";

import { formatDayRange } from "#lib/utils/date-time-format.ts";
import type { DayRange } from "#lib/utils/date-time-format.ts";
import { dayToUtcDate, utcDateToDay } from "#lib/utils/date-time.ts";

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
  return (
    <Popover onOpenChange={onOpenChange}>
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
          autoFocus
          mode="range"
          required
          selected={{
            from: dayToUtcDate(value.firstDay),
            to: dayToUtcDate(value.lastDay),
          }}
          defaultMonth={dayToUtcDate(value.firstDay)}
          timeZone="UTC"
          onSelect={(range) => {
            if (range.from === undefined) {
              return;
            }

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
