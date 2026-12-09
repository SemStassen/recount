import { useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRateAt } from "@recount/domain/billing";
import { Client, UpdateClientCommand } from "@recount/domain/client";
import { calendarDateInZone } from "@recount/kernel";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getClientQuery } from "#atoms/client.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { AppPageContent, AppPageToolbar } from "#components/app-page.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";
import { changedValues } from "#utils/changed-values.ts";

const UpdateClientForm = Schema.Struct({
  name: Client.fields.name,
});

const clientRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId"
);

const styles = stylex.create({
  form: {
    flex: "1",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
  },
  fields: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  rateRow: {
    gap: $spacing[4],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
  },
  rateMeta: {
    gap: $spacing[0.5],
    display: "flex",
    flexDirection: "column",
  },
  rateLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  rateValue: {
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  rateLink: {
    textDecoration: {
      default: "none",
      ":hover": "underline",
    },
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
});

export function ClientDetailPage() {
  const { clientId } = clientRoute.useParams();
  const { timeZone } = useWorkspace();
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const today = calendarDateInZone(nowUtc, timeZone);

  const client = useWorkspaceQuerySuspense((workspaceId) =>
    getClientQuery(workspaceId, { id: clientId })
  );

  const viewableBilling = useWorkspaceQuerySuspense(getViewableBillingQuery);

  const form = useWorkspaceForm({
    formId: "update-client",
    schema: UpdateClientForm,
    defaultValues: {
      name: client.name,
    },
    onSubmit: ({ value }) => {
      const patch = changedValues(client, value);

      if (Object.keys(patch).length === 0) {
        return Effect.void;
      }

      return withExitToast(
        mutateWorkspace(
          UpdateClientCommand.make({ clientId: client.id, patch })
        ),
        {
          success: "Client updated",
          failure: "Couldn't update client",
          errorMessages: {
            "client/ClientNotFoundError": "This client no longer exists.",
          },
        }
      );
    },
  });

  return (
    <form.AppForm>
      <form.Form {...stylex.props(styles.form)}>
        <AppPageToolbar>
          <form.SubmitButton variant="primary" size="sm">
            Update client
          </form.SubmitButton>
        </AppPageToolbar>
        <AppPageContent width="wide">
          <div {...stylex.props(styles.fields)}>
            <form.AppField
              name="name"
              children={(field) => (
                <field.Input
                  label={{
                    children: "Name",
                    xstyle: a11yStyles.visuallyHidden,
                  }}
                  input={{ type: "text", size: "xl", variant: "ghost" }}
                />
              )}
            />
            {Option.match(viewableBilling, {
              onNone: () => null,
              onSome: ({ settings, hourlyRates }) => {
                const effectiveRate = effectiveHourlyRateAt(
                  hourlyRates,
                  { projectId: null, clientId: client.id },
                  today
                );

                return (
                  <div {...stylex.props(styles.rateRow)}>
                    <div {...stylex.props(styles.rateMeta)}>
                      <span {...stylex.props(styles.rateLabel)}>Rate</span>
                      <span {...stylex.props(styles.rateValue)}>
                        {effectiveRate === null
                          ? "No rate set"
                          : makeMoneyFormat(settings.currency).formatHourlyRate(
                              effectiveRate
                            )}
                      </span>
                    </div>
                    <Link
                      from="/$workspaceSlug/clients/$clientId"
                      to="/$workspaceSlug/clients/$clientId/rates"
                      {...stylex.props(styles.rateLink)}
                    >
                      Manage rates
                    </Link>
                  </div>
                );
              },
            })}
          </div>
        </AppPageContent>
      </form.Form>
    </form.AppForm>
  );
}
