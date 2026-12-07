import { ProjectBudgetRenewal, RetainerFirstDay } from "@recount/domain/budget";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { Array, DateTime, Order } from "effect";

import { FormField } from "#components/app-form.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { currentMonth, formatMonth } from "#lib/date-time-format.ts";

const renewalItems = [
  { label: "One total", value: "never" },
  { label: "Every month", value: "monthly" },
] as const;

/** The first days of the months a Retainer can start in, oldest first: two years back to one year ahead. */
function retainerFirstDaysAround(
  currentRetainerFirstDay: RetainerFirstDay
): ReadonlyArray<RetainerFirstDay> {
  return Array.range(-24, 12).map((months) =>
    RetainerFirstDay.make(
      DateTime.formatIsoDateUtc(
        DateTime.add(DateTime.makeUnsafe(currentRetainerFirstDay), { months })
      )
    )
  );
}

interface ProjectBudgetRenewalFieldsProps {
  readonly value: ProjectBudgetRenewal;
  readonly onValueChange: (value: ProjectBudgetRenewal) => void;
  readonly onBlur: () => void;
}

export function ProjectBudgetRenewalFields({
  value,
  onValueChange,
  onBlur,
}: ProjectBudgetRenewalFieldsProps) {
  const { timeZone } = useWorkspace();

  const currentRetainerFirstDay = RetainerFirstDay.make(
    currentMonth(timeZone).firstDay
  );

  return (
    <>
      <FormField label={{ children: "Budget renews" }}>
        <Select
          items={renewalItems}
          value={ProjectBudgetRenewal.match(value, {
            Never: () => "never" as const,
            Monthly: () => "monthly" as const,
          })}
          onValueChange={(renewal) => {
            onValueChange(
              renewal === "monthly"
                ? ProjectBudgetRenewal.cases.Monthly.make({
                    firstDay: currentRetainerFirstDay,
                  })
                : ProjectBudgetRenewal.cases.Never.make({})
            );
          }}
        >
          <SelectTrigger onBlur={onBlur}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {renewalItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <SelectItemText>{item.label}</SelectItemText>
                <SelectItemIndicator />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      {ProjectBudgetRenewal.match(value, {
        Never: () => null,
        Monthly: ({ firstDay }) => {
          // A Retainer keeps a first month that is outside the offered months.
          const firstDayItems = Array.sort(
            Array.dedupe([
              ...retainerFirstDaysAround(currentRetainerFirstDay),
              firstDay,
            ]),
            Order.String
          ).map((retainerFirstDay) => ({
            label: formatMonth(retainerFirstDay),
            value: retainerFirstDay,
          }));

          return (
            <FormField label={{ children: "First month" }}>
              <Select
                items={firstDayItems}
                value={firstDay}
                onValueChange={(nextFirstDay) => {
                  if (nextFirstDay !== null) {
                    onValueChange(
                      ProjectBudgetRenewal.cases.Monthly.make({
                        firstDay: nextFirstDay,
                      })
                    );
                  }
                }}
              >
                <SelectTrigger onBlur={onBlur}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {firstDayItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      <SelectItemText>{item.label}</SelectItemText>
                      <SelectItemIndicator />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          );
        },
      })}
    </>
  );
}
