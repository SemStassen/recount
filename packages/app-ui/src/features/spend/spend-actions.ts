import {
  CreateSpendCommand,
  DeleteSpendCommand,
  SpendTarget,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import type { Spend } from "@recount/domain/spend";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { askConfirmation } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { spendDialogHandle } from "./spend-dialog.tsx";

export const createSpendAction = defineAction<SpendTarget | null>({
  id: "spend.create",
  label: "Add spend",
  icon: Icons.Plus,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, CreateSpendCommand),
  runKey: (target) =>
    target === null
      ? "any"
      : SpendTarget.match(target, {
          Project: ({ projectId }) => `project:${projectId}`,
          WorkspaceMember: ({ workspaceMemberId }) =>
            `member:${workspaceMemberId}`,
        }),
  run: (target) =>
    Effect.sync(() => {
      spendDialogHandle.openWithPayload({ kind: "create", target });
    }),
});

const updateSpendAction = defineAction<Spend>({
  id: "spend.update",
  label: { short: "Edit", full: "Edit spend" },
  icon: Icons.Edit,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, UpdateSpendCommand),
  run: (spend) =>
    Effect.sync(() => {
      spendDialogHandle.openWithPayload({ kind: "edit", spend });
    }),
});

const deleteSpendAction = defineAction<Spend>({
  id: "spend.delete",
  label: { short: "Delete", full: "Delete spend" },
  icon: Icons.Delete,
  isAvailable: (_, selfWorkspaceMember) =>
    mayRunCommand(selfWorkspaceMember.role, DeleteSpendCommand),
  run: Effect.fnUntraced(function* (spend) {
    const isConfirmed = yield* askConfirmation({
      title: `Delete spend from ${spend.vendor}`,
      description:
        "Budgets no longer count it. Deleted spend is permanently lost.",
      confirmLabel: "Delete spend",
    });

    if (!isConfirmed) {
      return;
    }

    yield* withExitToast(
      mutateWorkspace(DeleteSpendCommand.make({ spendId: spend.id })),
      {
        success: "Spend deleted",
        failure: "Couldn't delete spend",
        errorMessages: {
          "spend/SpendNotFoundError": "This spend no longer exists.",
        },
      }
    );
  }),
});

export const spendActions: ReadonlyArray<Action<Spend>> = [
  updateSpendAction,
  deleteSpendAction,
];
