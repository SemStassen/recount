import {
  CreateSpendCommand,
  DeleteSpendCommand,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import type { Spend, SpendTarget } from "@recount/domain/spend";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import { confirm, toastExit } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

import { spendDialogHandle } from "./spend-dialog.tsx";

export const addSpend = defineAction<SpendTarget | null>({
  id: "spend.add",
  label: { short: "Add spend", full: "Add spend" },
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateSpendCommand),
  run: (target) =>
    Effect.sync(() => {
      spendDialogHandle.openWithPayload({ kind: "create", target });
    }),
});

const editSpend = defineAction<Spend>({
  id: "spend.edit",
  label: { short: "Edit", full: "Edit spend" },
  icon: Icons.Edit,
  isAvailable: (_, { self }) => mayRunCommand(self.role, UpdateSpendCommand),
  run: (spend) =>
    Effect.sync(() => {
      spendDialogHandle.openWithPayload({ kind: "edit", spend });
    }),
});

const deleteSpend = defineAction<Spend>({
  id: "spend.delete",
  label: { short: "Delete", full: "Delete spend" },
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteSpendCommand),
  run: Effect.fnUntraced(function* (spend: Spend, { workspace }: ActionViewer) {
    const isConfirmed = yield* confirm({
      title: `Delete spend from ${spend.vendor}`,
      description:
        "Budgets no longer count it. Deleted spend is permanently lost.",
      confirmLabel: "Delete spend",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        DeleteSpendCommand.make({ input: { id: spend.id } }),
      ])
    );

    yield* toastExit(exit, {
      failure: "Couldn't delete spend",
      errorMessages: {
        "spend/SpendNotFoundError": "This spend no longer exists.",
      },
    });
  }),
});

export const spendActions: ReadonlyArray<Action<Spend>> = [
  editSpend,
  deleteSpend,
];
