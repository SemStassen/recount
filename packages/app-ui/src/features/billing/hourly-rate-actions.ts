import type { HourlyRate } from "@recount/domain/billing";
import {
  DeleteHourlyRateCommand,
  HourlyRateTarget,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { canRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { formatDay } from "#lib/date-time-format.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { hourlyRateDialogHandle } from "./hourly-rate-dialog.tsx";

const hourlyRateErrorMessages = {
  "client/ClientNotFoundError": "This client no longer exists.",
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

function targetRunKey(target: HourlyRateTarget): string {
  return HourlyRateTarget.match(target, {
    Client: ({ clientId }) => `client:${clientId}`,
    Project: ({ projectId }) => `project:${projectId}`,
  });
}

function hourlyRateRunKey(hourlyRate: HourlyRate): string {
  return `${targetRunKey(hourlyRate.target)}:${hourlyRate.effectiveFrom ?? "always"}`;
}

export interface CreateHourlyRateSubject {
  readonly target: HourlyRateTarget;
  readonly hasExistingEntries: boolean;
}

export const createHourlyRateAction = defineAction<CreateHourlyRateSubject>({
  id: "hourly-rate.create",
  label: ({ hasExistingEntries }) =>
    hasExistingEntries
      ? { short: "Change rate", full: "Change hourly rate" }
      : { short: "Set rate", full: "Set hourly rate" },
  icon: Icons.Plus,
  isAvailable: (_, selfWorkspaceMember) =>
    canRunCommand(selfWorkspaceMember.role, SetHourlyRateCommand),
  runKey: ({ target }) => targetRunKey(target),
  run: ({ target, hasExistingEntries }) =>
    Effect.sync(() => {
      hourlyRateDialogHandle.openWithPayload({
        kind: "create",
        target,
        hasExistingEntries,
      });
    }),
});

export const updateHourlyRateAction = defineAction<HourlyRate>({
  id: "hourly-rate.update",
  label: { short: "Edit", full: "Edit rate" },
  icon: Icons.Edit,
  isAvailable: (_, selfWorkspaceMember) =>
    canRunCommand(selfWorkspaceMember.role, SetHourlyRateCommand),
  runKey: hourlyRateRunKey,
  run: (hourlyRate) =>
    Effect.sync(() => {
      hourlyRateDialogHandle.openWithPayload({ kind: "update", hourlyRate });
    }),
});

const deleteHourlyRateAction = defineAction<HourlyRate>({
  id: "hourly-rate.delete",
  label: { short: "Delete", full: "Delete rate" },
  icon: Icons.Delete,
  isAvailable: (_, selfWorkspaceMember) =>
    canRunCommand(selfWorkspaceMember.role, DeleteHourlyRateCommand),
  confirmation: (hourlyRate) => ({
    title:
      hourlyRate.effectiveFrom === null
        ? "Delete starting rate"
        : `Delete rate from ${formatDay(hourlyRate.effectiveFrom)}`,
    description:
      "Removing this entry changes past and future billing calculations for that date range.",
    confirmLabel: "Delete rate",
  }),
  runKey: hourlyRateRunKey,
  run: (hourlyRate) =>
    withExitToast(
      mutateWorkspace(
        DeleteHourlyRateCommand.make({
          target: hourlyRate.target,
          effectiveFrom: hourlyRate.effectiveFrom,
        })
      ),
      {
        success: "Rate deleted",
        failure: "Couldn't delete rate",
        errorMessages: hourlyRateErrorMessages,
      }
    ),
});

export const hourlyRateActions: ReadonlyArray<Action<HourlyRate>> = [
  updateHourlyRateAction,
  deleteHourlyRateAction,
];
