import * as CalendarDate from "@recount/kernel/calendar-date";
import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import { FieldControl } from "@recount/ui/field";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@recount/ui/popover";
import { $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import { formatDay } from "#lib/date-time-format.ts";
import { dayToUtcDate, utcDateToDay } from "#lib/date-time.ts";

const styles = stylex.create({
  trigger: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.regular,
    justifyContent: "flex-start",
    width: "100%",
  },
});

export interface DayPickerProps {
  value: CalendarDate.CalendarDate;
  onValueChange: (value: CalendarDate.CalendarDate) => void;
  onOpenChange?: (isOpen: boolean) => void;
}

export function DayPicker({
  value,
  onValueChange,
  onOpenChange,
}: DayPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const formattedDay = formatDay(value);

  return (
    <Popover
      open={isOpen}
      onOpenChange={(nextOpen) => {
        setIsOpen(nextOpen);
        onOpenChange?.(nextOpen);
      }}
    >
      <FieldControl
        value={value}
        render={
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                xstyle={styles.trigger}
                aria-description={formattedDay}
              >
                {formattedDay}
              </Button>
            }
          />
        }
      />
      <PopoverContent align="start">
        <span {...stylex.props(a11yStyles.visuallyHidden)}>
          <PopoverTitle>Choose a date</PopoverTitle>
        </span>
        <Calendar
          autoFocus={true}
          mode="single"
          required={true}
          selected={dayToUtcDate(value)}
          defaultMonth={dayToUtcDate(value)}
          timeZone="UTC"
          onSelect={(date) => {
            onValueChange(CalendarDate.make(utcDateToDay(date)));
            setIsOpen(false);
            onOpenChange?.(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
