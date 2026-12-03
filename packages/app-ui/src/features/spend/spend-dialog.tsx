import {
  CreateSpendCommand,
  Spend,
  SpendTarget,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { Button } from "@recount/ui/button";
import {
  createDialogHandle,
  Dialog,
  DialogBody,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, DateTime, Effect, Equal, Option, Schema } from "effect";
import { Suspense } from "react";

import { getBillingQuery } from "#atoms/billing.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-member.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import type { AppComboboxGroup } from "#components/app-combobox.tsx";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { PendingIndicator } from "#components/pending-indicator.tsx";
import {
  workspaceMemberOption,
  projectOption,
} from "#components/picker-options.tsx";
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { SpendAmountInput } from "#lib/amount-input.ts";
import type { DayRange } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

type SpendDialogPayload =
  | { readonly kind: "create"; readonly target: SpendTarget | null }
  | { readonly kind: "update"; readonly spend: Spend };

export const spendDialogHandle = createDialogHandle<SpendDialogPayload>();

const SpendForm = Schema.Struct({
  target: Schema.NullOr(Schema.toType(SpendTarget)).pipe(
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

function currentMonth(timeZone: DateTime.TimeZone): DayRange {
  const today = DateTime.setZone(DateTime.nowUnsafe(), timeZone);

  return {
    firstDay: DateTime.formatIsoDate(DateTime.startOf(today, "month")),
    lastDay: DateTime.formatIsoDate(DateTime.endOf(today, "month")),
  };
}

interface SpendDialogFormProps {
  readonly payload: SpendDialogPayload;
}

function SpendDialogForm({ payload }: SpendDialogFormProps) {
  const workspace = useWorkspace();

  const { settings } = useWorkspaceQuerySuspense(getBillingQuery);
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const workspaceMembers = useWorkspaceQuerySuspense(listWorkspaceMembersQuery);
  const spends = useWorkspaceQuerySuspense(listViewableSpendsQuery);

  const vendors = Array.dedupe(
    Option.getOrElse(spends, Array.empty).map(({ spend }) => spend.vendor)
  );

  const initialTarget =
    payload.kind === "update" ? payload.spend.target : payload.target;

  const projectItems = projects.flatMap((project) => {
    const value = SpendTarget.cases.Project.make({ projectId: project.id });

    // An archived Project stays available where the dialog starts from it.
    if (project.archivedAt !== null && !Equal.equals(value, initialTarget)) {
      return [];
    }

    return [{ value, ...projectOption(project) }];
  });

  const workspaceMemberItems = workspaceMembers.map((workspaceMember) => ({
    value: SpendTarget.cases.WorkspaceMember.make({
      workspaceMemberId: workspaceMember.id,
    }),
    ...workspaceMemberOption(workspaceMember),
  }));

  const targetGroups: ReadonlyArray<AppComboboxGroup<SpendTarget>> = [
    { label: "Projects", items: projectItems },
    { label: "People", items: workspaceMemberItems },
  ].filter(({ items }) => items.length > 0);

  const defaultValues: typeof SpendForm.Encoded =
    payload.kind === "update"
      ? {
          target: initialTarget,
          period: payload.spend.period,
          amount: Schema.encodeSync(SpendAmountInput)(payload.spend.amount),
          vendor: payload.spend.vendor,
          notes: payload.spend.notes,
        }
      : {
          target: initialTarget,
          period: currentMonth(workspace.timeZone),
          amount: "",
          vendor: "",
          notes: "",
        };

  const isMounted = useIsMounted();

  const form = useWorkspaceForm({
    formId: "spend",
    schema: SpendForm,
    defaultValues,
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const command =
        payload.kind === "update"
          ? UpdateSpendCommand.make({
              spendId: payload.spend.id,
              patch: value,
            })
          : CreateSpendCommand.make(value);

      yield* withExitToast(mutateWorkspace(command), {
        success: payload.kind === "update" ? "Spend updated" : "Spend added",
        failure:
          payload.kind === "update"
            ? "Couldn't update spend"
            : "Couldn't add spend",
        errorMessages: {
          "spend/SpendNotFoundError": "This spend no longer exists.",
          "project/ProjectNotFoundError": "The project no longer exists.",
          "workspace-member/WorkspaceMemberNotFoundError":
            "The person is no longer in this workspace.",
        },
      });

      if (isMounted()) {
        spendDialogHandle.close();
      }
    }),
  });

  return (
    <form.AppForm>
      <form.Form>
        <DialogHeader>
          <DialogTitle>
            {payload.kind === "update" ? "Edit spend" : "Add spend"}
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
            {payload.kind === "update" ? "Save" : "Add spend"}
          </form.SubmitButton>
        </DialogFooter>
      </form.Form>
    </form.AppForm>
  );
}

export function SpendDialog() {
  return (
    <Dialog handle={spendDialogHandle}>
      {({ payload }) =>
        payload && (
          <AppDialogContent>
            <Suspense fallback={<PendingIndicator />}>
              <SpendDialogForm payload={payload} />
            </Suspense>
          </AppDialogContent>
        )
      }
    </Dialog>
  );
}
