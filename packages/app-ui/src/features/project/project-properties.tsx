import { useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRateAt } from "@recount/domain/billing";
import { canAssignClient } from "@recount/domain/project";
import { addCalendarMonths, calendarDateInZone } from "@recount/kernel";
import { Card, CardContent, CardHeader, CardTitle } from "@recount/ui/card";
import {
  Collapsible,
  CollapsibleIndicator,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@recount/ui/collapsible";
import { motionTransitions } from "@recount/ui/motion";
import { Separator } from "@recount/ui/separator";
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@recount/ui/tabs";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useSelector } from "@tanstack/react-form";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Array, Option, Order } from "effect";
import { AnimatePresence, motion } from "motion/react";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { getProjectQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { withForm } from "#components/app-form.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatLongMonthYear } from "#lib/date-time-format.ts";
import { currentMonth } from "#lib/date-time.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { emptyUpdateProjectFormValues } from "./update-project-form-schema.ts";

const projectRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId"
);

const styles = stylex.create({
  collapsible: {
    overflow: "hidden",
  },
  collapsibleContent: {
    paddingBlockStart: $spacing[4],
  },
  rateRow: {
    gap: $spacing[2],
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
  rateHint: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
});

export const ProjectProperties = withForm({
  defaultValues: emptyUpdateProjectFormValues,
  // oxlint-disable-next-line eslint/func-name-matching -- Named for React DevTools.
  render: function Render({ form }) {
    const { projectId } = projectRoute.useParams();

    const project = useWorkspaceQuerySuspense((workspaceId) =>
      getProjectQuery(workspaceId, { id: projectId })
    );

    const clients = useWorkspaceQuerySuspense(listClientsQuery);
    const { timeZone } = useWorkspace();
    const nowUtc = useAtomValue(nowUtcMinuteAtom);
    const today = calendarDateInZone(nowUtc, timeZone);

    const viewableBilling = useWorkspaceQuerySuspense(getViewableBillingQuery);

    const clientId = useSelector(form.store, (state) => state.values.clientId);
    const hasUnsavedClientChange = clientId !== project.clientId;

    return (
      <Collapsible defaultOpen={true} render={<Card render={<section />} />}>
        <CardHeader>
          <CardTitle>
            <CollapsibleTrigger>
              Properties
              <CollapsibleIndicator />
            </CollapsibleTrigger>
          </CardTitle>
        </CardHeader>
        <CollapsiblePanel keepMounted={true}>
          <CardContent>
            <form.AppField
              name="clientId"
              children={(field) => (
                <field.Select
                  label={{ children: "Client" }}
                  select={{
                    items: [
                      { label: "No client", value: null },
                      ...clients
                        .filter((c) => canAssignClient(c) || c.id === clientId)
                        .map((c) => ({
                          label: c.name,
                          value: c.id,
                        })),
                    ],
                  }}
                />
              )}
            />
            <form.AppField
              name="isBillable"
              children={(field) => (
                <field.Switch label={{ children: "Billable" }} />
              )}
            />
            {Option.match(viewableBilling, {
              onNone: () => null,
              onSome: ({ settings, hourlyRates }) => {
                const effectiveRate = effectiveHourlyRateAt(
                  hourlyRates,
                  { projectId, clientId: project.clientId },
                  today
                );

                return (
                  <>
                    <div {...stylex.props(styles.rateRow)}>
                      <div {...stylex.props(styles.rateMeta)}>
                        <span {...stylex.props(styles.rateLabel)}>Rate</span>
                        <span {...stylex.props(styles.rateValue)}>
                          {effectiveRate === null
                            ? "No rate set"
                            : makeMoneyFormat(
                                settings.currency
                              ).formatHourlyRate(effectiveRate)}
                        </span>
                        {hasUnsavedClientChange && (
                          <span {...stylex.props(styles.rateHint)}>
                            Save to apply the new client&apos;s rate.
                          </span>
                        )}
                      </div>
                      <Link
                        from="/$workspaceSlug/projects/$projectId"
                        to="/$workspaceSlug/projects/$projectId/rates"
                        {...stylex.props(styles.rateLink)}
                      >
                        Manage rates
                      </Link>
                    </div>
                    <Separator />
                    <form.AppField
                      name="budgetKind"
                      children={(budgetKindField) => {
                        const isRetainer =
                          budgetKindField.state.value === "MonthlyRetainer";

                        const thisMonth = currentMonth(timeZone);

                        return (
                          <Tabs
                            value={budgetKindField.state.value}
                            onValueChange={(value) => {
                              budgetKindField.handleChange(value);
                            }}
                          >
                            <TabsList aria-label="Budget type">
                              <TabsTab value="Fixed">Budget</TabsTab>
                              <TabsTab value="MonthlyRetainer">
                                Retainer
                              </TabsTab>
                              <TabsIndicator />
                            </TabsList>
                            <TabsPanel value={budgetKindField.state.value}>
                              <form.AppField
                                name="budget"
                                children={(field) => (
                                  <field.InputGroup
                                    label={{
                                      children: isRetainer
                                        ? "Monthly budget"
                                        : "Budget",
                                    }}
                                    prefix={
                                      makeMoneyFormat(settings.currency).symbol
                                    }
                                    input={{ placeholder: "0" }}
                                  />
                                )}
                              />
                              <AnimatePresence initial={false}>
                                {isRetainer && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={motionTransitions.standard}
                                    {...stylex.props(styles.collapsible)}
                                  >
                                    <div
                                      {...stylex.props(
                                        styles.collapsibleContent
                                      )}
                                    >
                                      <form.AppField
                                        name="budgetStartMonth"
                                        children={(field) => (
                                          <field.Select
                                            label={{ children: "Start month" }}
                                            select={{
                                              items: Array.sort(
                                                Array.dedupe([
                                                  ...Array.range(-24, 12).map(
                                                    (offset) =>
                                                      addCalendarMonths(
                                                        thisMonth,
                                                        offset
                                                      )
                                                  ),
                                                  field.state.value,
                                                ]),
                                                Order.String
                                              ).map((month) => ({
                                                label:
                                                  formatLongMonthYear(month),
                                                value: month,
                                              })),
                                            }}
                                          />
                                        )}
                                      />
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </TabsPanel>
                          </Tabs>
                        );
                      }}
                    />
                  </>
                );
              },
            })}
          </CardContent>
        </CollapsiblePanel>
      </Collapsible>
    );
  },
});
