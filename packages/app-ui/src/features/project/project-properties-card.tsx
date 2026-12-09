import { effectiveHourlyRate } from "@recount/domain/billing";
import { canAssignClient } from "@recount/domain/project";
import { addCalendarMonths } from "@recount/kernel";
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
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useSelector } from "@tanstack/react-form";
import { Array, Option, Order } from "effect";
import { AnimatePresence, motion } from "motion/react";

import { getManageableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { withForm } from "#components/app-form.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatLongMonthYear } from "#lib/date-time-format.ts";
import { currentMonth } from "#lib/date-time.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { emptyUpdateProjectFormValues } from "./update-project-form-schema.ts";

const styles = stylex.create({
  collapsible: {
    overflow: "hidden",
  },
  collapsibleContent: {
    paddingBlockStart: $spacing[4],
  },
});

export const ProjectPropertiesCard = withForm({
  defaultValues: emptyUpdateProjectFormValues,
  // oxlint-disable-next-line eslint/func-name-matching -- Named for React DevTools.
  render: function Render({ form }) {
    const clients = useWorkspaceQuerySuspense(listClientsQuery);
    const { timeZone } = useWorkspace();

    const manageableBilling = useWorkspaceQuerySuspense(
      getManageableBillingQuery
    );

    const clientId = useSelector(form.store, (state) => state.values.clientId);

    return (
      <Card render={<section />}>
        <Collapsible defaultOpen={true}>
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
                          .filter(
                            (c) => canAssignClient(c) || c.id === clientId
                          )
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
              {Option.match(manageableBilling, {
                onNone: () => null,
                onSome: ({ settings, hourlyRates }) => (
                  <>
                    <form.AppField
                      name="hourlyRate"
                      children={(field) => (
                        <field.HourlyRate
                          label={{ children: "Rate" }}
                          currency={settings.currency}
                          inheritedHourlyRate={effectiveHourlyRate(
                            hourlyRates,
                            {
                              projectId: null,
                              clientId,
                            }
                          )}
                        />
                      )}
                    />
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
                ),
              })}
            </CardContent>
          </CollapsiblePanel>
        </Collapsible>
      </Card>
    );
  },
});
