import {
  CreateSpendCommand,
  Spend,
  SpendTarget,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import {
  createDialogHandle,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Field, FieldLabel } from "@recount/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@recount/ui/popover";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { DateTime, Exit, Schema } from "effect";
import { useState } from "react";

import { getBillingQuery } from "#atoms/billing.ts";
import { listSpendsQuery } from "#atoms/budget.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { MoneyAmountInput } from "#lib/amount-input.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";
import { addCalendarDays, startOfDayInZone } from "#lib/utils/date-time.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { formatSpendPeriod } from "./spend-period.ts";

type SpendDialogPayload =
  | { readonly kind: "create"; readonly target: SpendTarget | null }
  | { readonly kind: "edit"; readonly spend: Spend };

export const spendDialogHandle = createDialogHandle<SpendDialogPayload>();

/** A target as one Combobox value, such as `Project:<id>`. */
function spendTargetKey(target: SpendTarget) {
  return SpendTarget.match(target, {
    Project: ({ projectId }) => `Project:${projectId}`,
    WorkspaceMember: ({ workspaceMemberId }) =>
      `WorkspaceMember:${workspaceMemberId}`,
  });
}

/** Local days, as the epoch milliseconds of their starts. The last day is included. */
const LocalDays = Schema.Struct({
  firstDay: Schema.Finite,
  lastDay: Schema.Finite,
});

const SpendForm = Schema.Struct({
  target: Schema.NullOr(Schema.String).pipe(
    Schema.refine((key): key is string => key !== null, {
      message: "Choose a project or a person",
    })
  ),
  days: LocalDays,
  amount: MoneyAmountInput,
  vendor: Spend.fields.vendor,
  note: Spend.fields.note,
});

const styles = stylex.create({
  body: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  row: {
    gap: $spacing[4],
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
  },
});

export function SpendDialog() {
  return (
    <Dialog handle={spendDialogHandle}>
      {({ payload }) =>
        payload && (
          <DialogContent>
            <SpendDialogForm payload={payload} />
          </DialogContent>
        )
      }
    </Dialog>
  );
}

interface SpendDialogFormProps {
  readonly payload: SpendDialogPayload;
}

function SpendDialogForm({ payload }: SpendDialogFormProps) {
  const exitToast = useExitToast();
  const { pushCommands } = usePushCommands();
  const zone = DateTime.zoneMakeLocal();

  const { settings } = useWorkspaceAtomSuspense(getBillingQuery);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);
  const spends = useWorkspaceAtomSuspense(listSpendsQuery);

  const vendors = [...new Set(spends.map((spend) => spend.vendor))];

  const initialTarget =
    payload.kind === "edit" ? payload.spend.target : payload.target;

  const initialTargetKey =
    initialTarget === null ? null : spendTargetKey(initialTarget);

  const targets = [
    ...projects.flatMap((project) => {
      const target = SpendTarget.cases.Project.make({ projectId: project.id });
      const key = spendTargetKey(target);

      // An archived Project stays available where the dialog starts from it.
      if (project.archivedAt !== null && key !== initialTargetKey) {
        return [];
      }

      return [{ target, key, label: project.name }];
    }),
    ...members.map((member) => {
      const target = SpendTarget.cases.WorkspaceMember.make({
        workspaceMemberId: member.id,
      });

      return {
        target,
        key: spendTargetKey(target),
        label: `${member.username} (person, split by their hours)`,
      };
    }),
  ];

  const targetsByKey = new Map(targets.map(({ key, target }) => [key, target]));

  const defaultValues: typeof SpendForm.Encoded =
    payload.kind === "edit"
      ? {
          target: initialTargetKey,
          days: localDays(payload.spend.period, zone),
          amount: Schema.encodeSync(MoneyAmountInput)(payload.spend.amount),
          vendor: payload.spend.vendor,
          note: payload.spend.note,
        }
      : {
          target: initialTargetKey,
          days: currentMonth(zone),
          amount: "",
          vendor: "",
          note: "",
        };

  const form = useAppForm({
    formId: "spend",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(SpendForm),
    },
    onSubmit: async ({ value }) => {
      const {
        target: targetKey,
        days,
        ...fields
      } = await appRuntime.runPromise(Schema.decodeEffect(SpendForm)(value));

      const target = targetsByKey.get(targetKey);

      if (target === undefined) {
        return;
      }

      const input = { ...fields, target, period: periodOf(days, zone) };

      // Days read in another zone than they were entered in would move an untouched period.
      const isPeriodUnchanged =
        days.firstDay === defaultValues.days.firstDay &&
        days.lastDay === defaultValues.days.lastDay;

      const patch = isPeriodUnchanged ? { ...fields, target } : input;

      const command =
        payload.kind === "edit"
          ? UpdateSpendCommand.make({ input: { id: payload.spend.id, patch } })
          : CreateSpendCommand.make({ input });

      const exit = await pushCommands([command]);

      exitToast(exit, {
        success: payload.kind === "edit" ? "Spend updated" : "Spend added",
        failure:
          payload.kind === "edit"
            ? "Couldn't update spend"
            : "Couldn't add spend",
        errorMessages: {
          "spend/SpendNotFoundError": "This spend no longer exists.",
          "project/ProjectNotFoundError": "The project no longer exists.",
          "workspace-member/WorkspaceMemberNotFoundError":
            "The person is no longer in this workspace.",
        },
      });

      if (Exit.isSuccess(exit)) {
        spendDialogHandle.close();
      }
    },
  });

  return (
    <form.AppForm>
      <form.Form>
        <DialogHeader>
          <DialogTitle>
            {payload.kind === "edit" ? "Edit spend" : "Add spend"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div {...stylex.props(styles.body)}>
            <form.AppField
              name="target"
              children={(field) => (
                <field.Combobox
                  label={{ children: "Paid for" }}
                  placeholder="Choose a project or a person"
                  description={{
                    children:
                      "A person's spend is split across their projects by the hours they tracked in the period.",
                  }}
                  combobox={{
                    items: targets.map(({ key, label }) => ({
                      value: key,
                      label,
                    })),
                  }}
                />
              )}
            />
            <div {...stylex.props(styles.row)}>
              <form.AppField
                name="amount"
                children={(field) => (
                  <field.InputGroup
                    label={{ children: "Amount" }}
                    prefix={makeMoneyFormat(settings.currency).symbol}
                    input={{ placeholder: "0.00" }}
                  />
                )}
              />
              <form.Field
                name="days"
                children={(field) => (
                  <LocalDaysPicker
                    value={field.state.value}
                    zone={zone}
                    onChange={field.handleChange}
                  />
                )}
              />
            </div>
            <form.AppField
              name="vendor"
              children={(field) => (
                <field.Input
                  label={{ children: "Vendor" }}
                  input={{
                    type: "text",
                    list: "spend-vendors",
                    placeholder: "Anthropic, Cursor, a review tool...",
                  }}
                />
              )}
            />
            <datalist id="spend-vendors">
              {vendors.map((vendor) => (
                <option key={vendor} value={vendor}>
                  {vendor}
                </option>
              ))}
            </datalist>
            <form.AppField
              name="note"
              children={(field) => (
                <field.Textarea
                  label={{ children: "Note" }}
                  textarea={{
                    placeholder: "Invoice number, what it paid for...",
                  }}
                />
              )}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost">Cancel</Button>} />
          <form.SubmitButton variant="primary">
            {payload.kind === "edit" ? "Save" : "Add spend"}
          </form.SubmitButton>
        </DialogFooter>
      </form.Form>
    </form.AppForm>
  );
}

interface LocalDaysPickerProps {
  readonly value: typeof LocalDays.Type;
  readonly zone: DateTime.TimeZone;
  readonly onChange: (value: typeof LocalDays.Type) => void;
}

function LocalDaysPicker({ value, zone, onChange }: LocalDaysPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const period = periodOf(value, zone);

  return (
    <Field>
      <FieldLabel>Period</FieldLabel>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger
          render={
            <Button variant="outline">{formatSpendPeriod(period, zone)}</Button>
          }
        />
        <PopoverContent align="start">
          <Calendar
            autoFocus
            mode="range"
            required
            selected={{
              from: DateTime.toDate(DateTime.makeUnsafe(value.firstDay)),
              to: DateTime.toDate(DateTime.makeUnsafe(value.lastDay)),
            }}
            defaultMonth={DateTime.toDate(DateTime.makeUnsafe(value.firstDay))}
            timeZone={DateTime.zoneToString(zone)}
            onSelect={(range) => {
              if (range.from === undefined) {
                return;
              }

              onChange({
                firstDay: localDayStart(range.from, zone),
                lastDay: localDayStart(range.to ?? range.from, zone),
              });
            }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
}

function localDayStart(date: Date, zone: DateTime.TimeZone) {
  return DateTime.toEpochMillis(
    startOfDayInZone(DateTime.makeUnsafe(date), zone)
  );
}

function currentMonth(zone: DateTime.TimeZone) {
  const firstDay = DateTime.startOf(
    DateTime.setZone(DateTime.nowUnsafe(), zone),
    "month"
  );

  return {
    firstDay: DateTime.toEpochMillis(firstDay),
    lastDay: DateTime.toEpochMillis(
      addCalendarDays(
        DateTime.startOf(DateTime.add(firstDay, { months: 1 }), "day"),
        -1
      )
    ),
  };
}

function localDays({ start, end }: Spend["period"], zone: DateTime.TimeZone) {
  return {
    firstDay: DateTime.toEpochMillis(startOfDayInZone(start, zone)),
    lastDay: DateTime.toEpochMillis(
      addCalendarDays(startOfDayInZone(end, zone), -1)
    ),
  };
}

function periodOf(
  { firstDay, lastDay }: typeof LocalDays.Type,
  zone: DateTime.TimeZone
): Spend["period"] {
  return {
    start: DateTime.toUtc(
      startOfDayInZone(DateTime.makeUnsafe(firstDay), zone)
    ),
    end: DateTime.toUtc(
      addCalendarDays(startOfDayInZone(DateTime.makeUnsafe(lastDay), zone), 1)
    ),
  };
}
