import { useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRate } from "@recount/domain/billing";
import { canAssignClient } from "@recount/domain/project";
import { addCalendarMonths } from "@recount/kernel";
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
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useSelector } from "@tanstack/react-form";
import { Array, Option, Order } from "effect";
import { AnimatePresence, motion } from "motion/react";

import { ActionIconButton } from "#action/action-icon-button.tsx";
import { useRegisterSectionAction } from "#action/registered-actions.ts";
import { getManageableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { isProjectPropertiesPanelOpenAtom } from "#atoms/device-settings.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { withForm } from "#components/app-form.tsx";
import { AppPanel } from "#components/app-panel.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { formatLongMonthYear } from "#lib/date-time-format.ts";
import { currentMonth } from "#lib/date-time.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import {
  closeProjectPropertiesPanelAction,
  openProjectPropertiesPanelAction,
} from "./project-properties-panel-actions.ts";
import { emptyUpdateProjectFormValues } from "./update-project-form-schema.ts";

const styles = stylex.create({
  scroll: {
    gap: $spacing[4],
    paddingInline: $spacing[4],
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    paddingBlockEnd: $spacing[4],
    overflowY: "auto",
    width: 320,
  },
  card: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[4],
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  collapsible: {
    overflow: "hidden",
  },
  collapsibleContent: {
    paddingBlockStart: $spacing[4],
  },
});

export function ProjectPropertiesPanelToggle() {
  const isOpen = useAtomValue(isProjectPropertiesPanelOpenAtom);

  const action = isOpen
    ? closeProjectPropertiesPanelAction
    : openProjectPropertiesPanelAction;

  useRegisterSectionAction("navigation", action);

  return (
    <ActionIconButton
      action={action}
      subject={undefined}
      variant="ghost"
      tooltip={{ side: "bottom" }}
    />
  );
}

interface ProjectPropertiesPanelProps {
  readonly children: React.ReactNode;
}

export function ProjectPropertiesPanel({
  children,
}: ProjectPropertiesPanelProps) {
  const isOpen = useAtomValue(isProjectPropertiesPanelOpenAtom);

  return (
    <AppPanel isOpen={isOpen}>
      <div {...stylex.props(styles.scroll)}>{children}</div>
    </AppPanel>
  );
}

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
      <section {...stylex.props(styles.card)}>
        <h2 {...stylex.props(styles.title)}>Properties</h2>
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
                    inheritedHourlyRate={effectiveHourlyRate(hourlyRates, {
                      projectId: null,
                      clientId,
                    })}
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
                        <TabsTab value="MonthlyRetainer">Retainer</TabsTab>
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
                              prefix={makeMoneyFormat(settings.currency).symbol}
                              input={{
                                placeholder: isRetainer
                                  ? "No retainer"
                                  : "No budget",
                              }}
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
                              <div {...stylex.props(styles.collapsibleContent)}>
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
                                          label: formatLongMonthYear(month),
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
      </section>
    );
  },
});
