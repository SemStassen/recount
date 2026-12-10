import { CurrencyCode } from "@recount/domain/billing";
import { CreateSpendCommand, Spend, SpendTarget } from "@recount/domain/spend";
import { SpendId, generateUuid } from "@recount/kernel";
import type { ProjectId } from "@recount/kernel";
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
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { BigDecimal, DateTime, Effect, Schema } from "effect";
import { Suspense } from "react";

import { getBillingQuery } from "#atoms/billing.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { PendingIndicator } from "#components/pending-indicator.tsx";
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { agentProviderLabels } from "#host/agent-activity.ts";
import type { AgentSpendCandidate } from "#host/agent-activity.ts";
import { useAppHost } from "#host/app-host.tsx";
import {
  formatAgentSpendNotes,
  formatEstimateLabel,
  formatTokenCount,
  formatWorkspaceDay,
} from "#lib/agent-activity-format.ts";
import { SpendAmountInput } from "#lib/amount-input.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export interface AgentSpendConfirmPayload {
  readonly candidate: AgentSpendCandidate;
  readonly projectId: ProjectId;
  readonly projectName: string;
  readonly shouldShowWorkspaceZone: boolean;
}

export const agentSpendConfirmDialogHandle =
  createDialogHandle<AgentSpendConfirmPayload>();

const usdCurrencyCode = CurrencyCode.make("USD");
const minimumPrefillUsd = BigDecimal.make(1n, 2);

const ConfirmAgentSpendForm = Schema.Struct({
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
  summary: {
    padding: $spacing[3],
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[1.5],
    backgroundColor: $color.muted,
    display: "flex",
    flexDirection: "column",
  },
  summaryTitle: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  summaryMeta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
  },
  notice: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    lineHeight: 1.5,
  },
});

interface AgentSpendConfirmFormProps {
  readonly payload: AgentSpendConfirmPayload;
}

function AgentSpendConfirmForm({ payload }: AgentSpendConfirmFormProps) {
  const { candidate, projectId, projectName, shouldShowWorkspaceZone } =
    payload;

  const workspace = useWorkspace();
  const { settings } = useWorkspaceQuerySuspense(getBillingQuery);
  const { agentActivity } = useAppHost();
  const isMounted = useIsMounted();

  const canPrefillUsd =
    settings.currency === usdCurrencyCode &&
    !candidate.hasUnpricedModels &&
    candidate.estimatedListPriceUsd !== null &&
    BigDecimal.isGreaterThanOrEqualTo(
      candidate.estimatedListPriceUsd,
      minimumPrefillUsd
    );

  const defaultAmount = canPrefillUsd
    ? makeMoneyFormat(usdCurrencyCode).formatDecimal(
        candidate.estimatedListPriceUsd
      )
    : "";

  const form = useWorkspaceForm({
    formId: "confirm-agent-spend",
    schema: ConfirmAgentSpendForm,
    defaultValues: {
      amount: defaultAmount,
      vendor: candidate.vendor,
      notes: formatAgentSpendNotes(candidate),
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const spendId = SpendId.make(generateUuid());

      // Reserve event IDs with the pre-generated SpendId before dispatch so an interrupted
      // confirmation cannot silently leave the same events eligible for duplicate Spend creation.
      if (agentActivity.kind === "supported") {
        yield* agentActivity.operations
          .recordConfirmedSpend({
            workspaceId: workspace.id,
            workspaceDay: candidate.workspaceDay,
            repoKey: candidate.repoKey,
            provider: candidate.provider,
            eventIds: candidate.eventIds,
            spendId,
          })
          .pipe(
            Effect.catchCause((cause) =>
              Effect.logError(
                "Failed to reserve confirmed agent spend watermark.",
                cause
              )
            )
          );
      }

      yield* withExitToast(
        mutateWorkspace(
          CreateSpendCommand.make({
            spendId,
            target: SpendTarget.cases.Project.make({ projectId }),
            period: {
              firstDay: candidate.workspaceDay,
              lastDay: candidate.workspaceDay,
            },
            amount: value.amount,
            vendor: value.vendor,
            notes: value.notes,
          })
        ),
        {
          success: "Spend added",
          failure: "Couldn't add spend",
          errorMessages: {
            "project/ProjectNotFoundError": "The project no longer exists.",
          },
        }
      ).pipe(
        Effect.onError(() =>
          agentActivity.kind === "supported"
            ? agentActivity.operations
                .releaseConfirmedSpend({
                  workspaceId: workspace.id,
                  spendId,
                })
                .pipe(
                  Effect.catchCause((cause) =>
                    Effect.logError(
                      "Failed to release agent spend reservation after error.",
                      cause
                    )
                  )
                )
            : Effect.void
        )
      );

      if (isMounted()) {
        agentSpendConfirmDialogHandle.close();
      }
    }),
  });

  const sessionWord = candidate.sessionCount === 1 ? "session" : "sessions";

  return (
    <form.AppForm>
      <form.Form>
        <DialogHeader>
          <DialogTitle>Add as spend</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div {...stylex.props(styles.body)}>
            <div {...stylex.props(styles.summary)}>
              <div {...stylex.props(styles.summaryTitle)}>
                {projectName} · {candidate.repoName} ·{" "}
                {agentProviderLabels[candidate.provider]}
              </div>
              <div {...stylex.props(styles.summaryMeta)}>
                {formatWorkspaceDay(candidate.workspaceDay)}
                {shouldShowWorkspaceZone
                  ? ` · Workspace time zone (${DateTime.zoneToString(workspace.timeZone)})`
                  : null}
              </div>
              <div {...stylex.props(styles.summaryMeta)}>
                {candidate.sessionCount} {sessionWord} ·{" "}
                {formatTokenCount(candidate.tokens.totalTokens)} tokens ·{" "}
                {formatEstimateLabel(candidate)}
                {candidate.estimatedListPriceUsd === null
                  ? null
                  : " at API list price"}
              </div>
            </div>

            <p {...stylex.props(styles.notice)}>
              {canPrefillUsd
                ? "The amount is an estimate at API list price. Change it to what you paid. If a subscription covers this usage and its cost is already in spend, do not add it again."
                : `Enter the amount you paid in ${settings.currency}. If a subscription covers this usage and its cost is already in spend, do not add it again.`}
            </p>

            <form.AppField
              name="amount"
              children={(field) => (
                <field.InputGroup
                  label={{ children: `Amount (${settings.currency})` }}
                  prefix={makeMoneyFormat(settings.currency).symbol}
                  input={{ placeholder: "0.00" }}
                />
              )}
            />

            <form.AppField
              name="vendor"
              children={(field) => (
                <field.Input
                  label={{ children: "Vendor" }}
                  input={{ type: "text" }}
                />
              )}
            />

            <form.AppField
              name="notes"
              children={(field) => (
                <field.Textarea
                  label={{ children: "Notes" }}
                  textarea={{ placeholder: "Notes about this usage" }}
                />
              )}
            />

            <p {...stylex.props(styles.notice)}>
              Admins and owners see the amount, vendor, date, project and notes.
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost">Cancel</Button>} />
          <form.SubmitButton variant="primary">Add spend</form.SubmitButton>
        </DialogFooter>
      </form.Form>
    </form.AppForm>
  );
}

export function AgentSpendConfirmDialog() {
  return (
    <Dialog handle={agentSpendConfirmDialogHandle}>
      {({ payload }) =>
        payload && (
          <AppDialogContent>
            <Suspense fallback={<PendingIndicator />}>
              <AgentSpendConfirmForm payload={payload} />
            </Suspense>
          </AppDialogContent>
        )
      }
    </Dialog>
  );
}
