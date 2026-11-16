import { useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRate } from "@recount/domain/billing";
import { motionTransitions } from "@recount/ui/motion";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Option, Schema } from "effect";
import { AnimatePresence, motion } from "motion/react";

import { listClientsQuery } from "#atoms/clients.ts";
import { projectDetailsPanelOpenAtom } from "#atoms/settings.ts";
import { withForm } from "#components/app-form.tsx";
import { useManageableBilling } from "#hooks/use-manageable-billing.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { HourlyRateInput } from "#lib/hourly-rate-input.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import {
  emptyUpdateProjectFormValues,
  UpdateProjectForm,
} from "./update-project-form.ts";

const styles = stylex.create({
  shell: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
  scroll: {
    paddingInline: $spacing[4],
    flexShrink: 0,
    paddingBlockEnd: $spacing[4],
    paddingBlockStart: $spacing[12],
    overflowY: "auto",
    width: 320,
  },
  card: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
});

export const ProjectPropertiesPanel = withForm({
  defaultValues: emptyUpdateProjectFormValues,
  // oxlint-disable-next-line eslint/func-name-matching -- Named for React DevTools.
  render: function Render({ form }) {
    const isOpen = useAtomValue(projectDetailsPanelOpenAtom);
    const clients = useWorkspaceAtomSuspense(listClientsQuery);
    const manageableBilling = useManageableBilling();

    return (
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="project-properties-panel"
            initial={{ width: 0 }}
            animate={{ width: "auto" }}
            exit={{ width: 0 }}
            transition={motionTransitions.standard}
            {...stylex.props(styles.shell)}
          >
            <aside {...stylex.props(styles.scroll)}>
              <div {...stylex.props(styles.card)}>
                <h2 {...stylex.props(styles.title)}>Properties</h2>
                <form.AppField
                  name="clientId"
                  children={(field) => (
                    <field.Select
                      label={{ children: "Client" }}
                      select={{
                        items: [
                          { label: "No client", value: null },
                          ...clients.map((c) => ({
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
                    <form.Subscribe
                      selector={(state) =>
                        Schema.decodeSync(UpdateProjectForm.fields.clientId)(
                          state.values.clientId
                        )
                      }
                      children={(clientId) => (
                        <form.AppField
                          name="hourlyRate"
                          children={(field) => (
                            <field.InputGroup
                              label={{ children: "Rate" }}
                              prefix={makeMoneyFormat(settings.currency).symbol}
                              suffix="per hour"
                              input={{
                                placeholder: Schema.encodeSync(HourlyRateInput)(
                                  effectiveHourlyRate(hourlyRates, {
                                    projectId: null,
                                    clientId,
                                  })
                                ),
                              }}
                            />
                          )}
                        />
                      )}
                    />
                  ),
                })}
              </div>
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
    );
  },
});
