import {
  HourlyRateTarget,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import type { CurrencyCode, HourlyRate } from "@recount/domain/billing";
import { Schema } from "effect";

import type { FormFieldProps } from "#components/app-form.tsx";
import { useCommitForm } from "#hooks/use-commit-form.ts";

import { HourlyRateInput } from "./hourly-rate-input.ts";
import { ownHourlyRate } from "./hourly-rates.ts";

const HourlyRateFields = Schema.Struct({ amount: HourlyRateInput });

export interface HourlyRateFieldProps extends Pick<
  FormFieldProps,
  "layout" | "label" | "description"
> {
  /** Whose rate this field sets. */
  target: HourlyRateTarget;
  hourlyRates: ReadonlyArray<HourlyRate>;
  currency: CurrencyCode;
  /** The rate that applies while the field is empty. */
  placeholder?: string | undefined;
}

/** The rate set on one target. It commits by itself, so it can sit on any page. */
export function HourlyRateField({
  target,
  hourlyRates,
  currency,
  placeholder,
  ...props
}: HourlyRateFieldProps) {
  const form = useCommitForm({
    formId: `hourly-rate-${HourlyRateTarget.match(target, {
      Workspace: () => "workspace",
      WorkspaceMember: ({ workspaceMemberId }) => workspaceMemberId,
      Project: ({ projectId }) => projectId,
    })}`,
    schema: HourlyRateFields,
    value: { amount: ownHourlyRate(hourlyRates, target) },
    toCommand: ({ amount = null }) =>
      SetHourlyRateCommand.make({ input: { target, amount } }),
    failureTitle: "Couldn't update rate",
    failureMessages: {
      "project/ProjectNotFoundError": "This project no longer exists.",
      "workspace-member/WorkspaceMemberNotFoundError":
        "This member is no longer in the workspace.",
    },
  });

  return (
    <form.AppField
      name="amount"
      children={(field) => (
        <field.HourlyRate
          {...props}
          currency={currency}
          placeholder={placeholder}
        />
      )}
    />
  );
}
