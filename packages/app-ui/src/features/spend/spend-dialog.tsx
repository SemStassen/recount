import {
  CreateSpendCommand,
  Spend,
  SpendTarget,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import type { createDialogHandle } from "@recount/ui/dialog";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { Array, DateTime, Exit, Option, Schema } from "effect";
import { Suspense } from "react";

import { getBillingQuery } from "#atoms/billing.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { getViewableSpendsQuery } from "#atoms/spend.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { useAppForm } from "#components/app-form.tsx";
import { PendingIndicator } from "#components/pending-indicator.tsx";
import { memberOption, projectOption } from "#components/picker-options.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspace,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { SpendAmountInput } from "#lib/amount-input.ts";
import { makeMoneyFormat } from "#lib/money-format.ts";
import type { DayRange } from "#lib/utils/date-time-format.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export type SpendDialogPayload =
  | { readonly kind: "create"; readonly target: SpendTarget | null }
  | { readonly kind: "edit"; readonly spend: Spend };

interface SpendDialogProps {
  readonly handle: ReturnType<typeof createDialogHandle<SpendDialogPayload>>;
}

export function SpendDialog({ handle }: SpendDialogProps) {
  return (
    <Dialog handle={handle}>
      {({ payload }) =>
        payload && (
          <DialogContent>
            <Suspense fallback={<PendingIndicator />}>
              <SpendDialogForm
                payload={payload}
                onSaved={() => {
                  handle.close();
                }}
              />
            </Suspense>
          </DialogContent>
        )
      }
    </Dialog>
  );
}

// A Combobox value is a string, so a target travels as its JSON text.
const SpendTargetKey = Schema.NullOr(Schema.fromJsonString(SpendTarget));

const SpendForm = Schema.Struct({
  target: SpendTargetKey.pipe(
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
  readonly onSaved: () => void;
}

function SpendDialogForm({ payload, onSaved }: SpendDialogFormProps) {
  const exitToast = useExitToast();
  const { pushCommands } = usePushCommands();
  const workspace = useWorkspace();

  const { settings } = useWorkspaceAtomSuspense(getBillingQuery);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const members = useWorkspaceAtomSuspense(listWorkspaceMembersQuery);
  const spends = useWorkspaceAtomSuspense(getViewableSpendsQuery);

  const vendors = Array.dedupe(
    Option.getOrElse(spends, Array.empty).map(({ spend }) => spend.vendor)
  );

  const initialTarget =
    payload.kind === "edit" ? payload.spend.target : payload.target;

  const initialTargetKey = Schema.encodeSync(SpendTargetKey)(initialTarget);

  const projectItems = projects.flatMap((project) => {
    const value = Schema.encodeSync(SpendTargetKey)(
      SpendTarget.cases.Project.make({ projectId: project.id })
    );

    // An archived Project stays available where the dialog starts from it.
    if (project.archivedAt !== null && value !== initialTargetKey) {
      return [];
    }

    return [{ value, ...projectOption(project) }];
  });

  const memberItems = members.map((member) => ({
    value: Schema.encodeSync(SpendTargetKey)(
      SpendTarget.cases.WorkspaceMember.make({ workspaceMemberId: member.id })
    ),
    ...memberOption(member),
  }));

  const targetGroups = [
    { label: "Projects", items: projectItems },
    { label: "People", items: memberItems },
  ].filter(({ items }) => items.length > 0);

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
        onSaved();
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
                  description={{
                    children:
                      "A person's spend is split across their projects by the hours they tracked in the period.",
                  }}
                  combobox={{
                    items: targetGroups,
                    placeholder: "Choose a project or a person",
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
              <form.AppField
                name="period"
                children={(field) => (
                  <field.DayRangePicker label={{ children: "Period" }} />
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

function currentMonth(timeZone: DateTime.TimeZone): DayRange {
  const today = DateTime.setZone(DateTime.nowUnsafe(), timeZone);

  return {
    firstDay: DateTime.formatIsoDate(DateTime.startOf(today, "month")),
    lastDay: DateTime.formatIsoDate(DateTime.endOf(today, "month")),
  };
}
