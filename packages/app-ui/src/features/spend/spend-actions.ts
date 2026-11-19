import {
  CreateSpendCommand,
  DeleteSpendCommand,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import type { Spend, SpendTarget } from "@recount/domain/spend";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";

import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { spendDialogHandle } from "./spend-dialog.tsx";

/** The subject is what the new spend goes to, such as the Project on screen, or `null` to pick it in the dialog. */
export const addSpend = defineAction<SpendTarget | null>({
  id: "spend.add",
  label: "Add spend",
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateSpendCommand),
  run: (target) => {
    spendDialogHandle.openWithPayload({ kind: "create", target });
  },
});

const editSpend = defineAction<Spend>({
  id: "spend.edit",
  label: "Edit",
  commandLabel: "Edit spend",
  icon: Icons.Edit,
  isAvailable: (_, { self }) => mayRunCommand(self.role, UpdateSpendCommand),
  run: (spend) => {
    spendDialogHandle.openWithPayload({ kind: "edit", spend });
  },
});

const deleteSpend = defineAction<Spend>({
  id: "spend.delete",
  label: "Delete",
  commandLabel: "Delete spend",
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteSpendCommand),
  run: async (spend, { confirm, pushCommands, exitToast }) =>
    await confirm(
      {
        title: `Delete spend from ${spend.vendor}`,
        description:
          "Budgets no longer count it. Deleted spend is permanently lost.",
        confirmLabel: "Delete spend",
      },
      async () => {
        const exit = await pushCommands([
          DeleteSpendCommand.make({ input: { id: spend.id } }),
        ]);

        exitToast(exit, {
          failure: "Couldn't delete spend",
          errorMessages: {
            "spend/SpendNotFoundError": "This spend no longer exists.",
          },
        });

        return exit;
      }
    ),
});

/** Every action on one spend, in the order surfaces show them. */
export const spendActions: ReadonlyArray<Action<Spend>> = [
  editSpend,
  deleteSpend,
];
