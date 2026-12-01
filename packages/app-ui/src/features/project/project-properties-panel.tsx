import { useAtom, useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRate } from "@recount/domain/billing";
import { canAssignClient } from "@recount/domain/project";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useSelector } from "@tanstack/react-form";
import { useHotkey } from "@tanstack/react-hotkeys";
import { Option } from "effect";

import { getManageableBillingQuery } from "#atoms/billing.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { isProjectPropertiesPanelOpenAtom } from "#atoms/device-settings.ts";
import { useWorkspaceAtomSuspense } from "#atoms/use-workspace-atom.ts";
import { withForm } from "#components/app-form.tsx";
import { AppPanel, AppPanelToggle } from "#components/app-panel.tsx";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { emptyUpdateProjectFormValues } from "./update-project-form-schema.ts";

const styles = stylex.create({
  scroll: {
    paddingInline: $spacing[4],
    flexShrink: 0,
    paddingBlockEnd: $spacing[4],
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

export function ProjectPropertiesPanelToggle() {
  const [isOpen, setIsOpen] = useAtom(isProjectPropertiesPanelOpenAtom);

  useHotkey(
    "]",
    () => {
      setIsOpen(!isOpen);
    },
    { ignoreInputs: true }
  );

  return <AppPanelToggle isOpen={isOpen} onOpenChange={setIsOpen} />;
}

export const ProjectPropertiesPanel = withForm({
  defaultValues: emptyUpdateProjectFormValues,
  // oxlint-disable-next-line eslint/func-name-matching -- Named for React DevTools.
  render: function Render({ form }) {
    const isOpen = useAtomValue(isProjectPropertiesPanelOpenAtom);
    const clients = useWorkspaceAtomSuspense(listClientsQuery);

    const manageableBilling = useWorkspaceAtomSuspense(
      getManageableBillingQuery
    );

    const clientId = useSelector(form.store, (state) => state.values.clientId);

    return (
      <AppPanel isOpen={isOpen}>
        <div {...stylex.props(styles.scroll)}>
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
                  <form.AppField
                    name="budget"
                    children={(field) => (
                      <field.InputGroup
                        label={{ children: "Budget" }}
                        prefix={makeMoneyFormat(settings.currency).symbol}
                        input={{ placeholder: "No budget" }}
                      />
                    )}
                  />
                </>
              ),
            })}
          </div>
        </div>
      </AppPanel>
    );
  },
});
