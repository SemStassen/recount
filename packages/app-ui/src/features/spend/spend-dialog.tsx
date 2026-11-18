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
import { DateTime, Exit, Option, Schema } from "effect";
import { useState } from "react";

import { getBillingQuery } from "#atoms/billing.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { getViewableSpendsQuery } from "#atoms/spend.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspace,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { SpendAmountInput } from "#lib/amount-input.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { dayToDate, formatSpendPeriod } from "./spend-period.ts";
import type { SpendPeriodText } from "./spend-period.ts";

type SpendDialogPayload =
  | { readonly kind: "create"; readonly target: SpendTarget | null }
  | { readonly kind: "edit"; readonly spend: Spend };

export const spendDialogHandle = createDialogHandle<SpendDialogPayload>();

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

// A Combobox value is a string, so a target travels as its JSON text.
const SpendTargetKey = Schema.fromJsonString(SpendTarget);

const SpendForm = Schema.Struct({
  target: Schema.NullOr(SpendTargetKey).pipe(
    Schema.refine((target): target is SpendTarget => target !== null, {
      message: "Choose a project or a person",
    })
  ),
  period: Spend.fields.period,
  amount: SpendAmountInput,
  vendor: Spend.fields.vendor,
  notes: Spend.fields.notes,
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

interface SpendDialogFormProps {
  readonly payload: SpendDialogPayload;
}

function SpendDialogForm({ payload }: SpendDialogFormProps) {
  const exitToast = useExitToast();
  const { pushCommands } = usePushCommands();
  const workspace = useWorkspace();

  const { settings } = useWorkspaceAtomSuspense(getBillingQuery);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);
  const spends = useWorkspaceAtomSuspense(getViewableSpendsQuery);

  const vendors = [
    ...new Set(
      Option.getOrElse(spends, () => []).map(({ spend }) => spend.vendor)
    ),
  ];

  const initialTarget =
    payload.kind === "edit" ? payload.spend.target : payload.target;

  const initialTargetKey =
    initialTarget === null
      ? null
      : Schema.encodeSync(SpendTargetKey)(initialTarget);

  const targetItems = [
    ...projects.flatMap((project) => {
      const value = Schema.encodeSync(SpendTargetKey)(
        SpendTarget.cases.Project.make({ projectId: project.id })
      );

      // An archived Project stays available where the dialog starts from it.
      if (project.archivedAt !== null && value !== initialTargetKey) {
        return [];
      }

      return [{ value, label: project.name }];
    }),
    ...members.map((member) => ({
      value: Schema.encodeSync(SpendTargetKey)(
        SpendTarget.cases.WorkspaceMember.make({
          workspaceMemberId: member.id,
        })
      ),
      label: `${member.username} (person, split by their hours)`,
    })),
  ];

  const defaultValues: typeof SpendForm.Encoded =
    payload.kind === "edit"
      ? {
          target: initialTargetKey,
          period: payload.spend.period,
          amount: Schema.encodeSync(SpendAmountInput)(payload.spend.amount),
          vendor: payload.spend.vendor,
          notes: payload.spend.notes,
        }
      : {
          target: initialTargetKey,
          period: currentMonth(workspace.timeZone),
          amount: "",
          vendor: "",
          notes: "",
        };

  const form = useAppForm({
    formId: "spend",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(SpendForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(SpendForm)(value)
      );

      const command =
        payload.kind === "edit"
          ? UpdateSpendCommand.make({
              input: { id: payload.spend.id, patch: input },
            })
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
                  combobox={{ items: targetItems }}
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
                name="period"
                children={(field) => (
                  <SpendPeriodPicker
                    value={field.state.value}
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
              name="notes"
              children={(field) => (
                <field.Textarea
                  label={{ children: "Notes" }}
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

function currentMonth(timeZone: DateTime.TimeZone): SpendPeriodText {
  const today = DateTime.setZone(DateTime.nowUnsafe(), timeZone);

  return {
    firstDay: DateTime.formatIsoDate(DateTime.startOf(today, "month")),
    lastDay: DateTime.formatIsoDate(DateTime.endOf(today, "month")),
  };
}

interface SpendPeriodPickerProps {
  readonly value: SpendPeriodText;
  readonly onChange: (value: SpendPeriodText) => void;
}

function SpendPeriodPicker({ value, onChange }: SpendPeriodPickerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Field>
      <FieldLabel>Period</FieldLabel>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger
          render={<Button variant="outline">{formatSpendPeriod(value)}</Button>}
        />
        <PopoverContent align="start">
          <Calendar
            autoFocus
            mode="range"
            required
            selected={{
              from: dayToDate(value.firstDay),
              to: dayToDate(value.lastDay),
            }}
            defaultMonth={dayToDate(value.firstDay)}
            timeZone="UTC"
            onSelect={(range) => {
              if (range.from === undefined) {
                return;
              }

              onChange({
                firstDay: dateToDay(range.from),
                lastDay: dateToDay(range.to ?? range.from),
              });
            }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
}

function dateToDay(date: Date): string {
  return DateTime.formatIsoDateUtc(DateTime.makeUnsafe(date));
}
