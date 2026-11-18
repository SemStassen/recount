import {
  CreateSpendCommand,
  DeleteSpendCommand,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import type { Spend, SpendTarget } from "@recount/domain/spend";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";

import { defineAction } from "#lib/action.ts";

import { spendDialogHandle } from "./spend-dialog.tsx";

/** The subject is what the new spend goes to, such as the Project on screen, or `null` to pick it in the dialog. */
export const addSpend = defineAction<SpendTarget | null>({
  label: "Add spend",
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateSpendCommand),
  run: (target) => {
    spendDialogHandle.openWithPayload({ kind: "create", target });
  },
});

export const editSpend = defineAction<Spend>({
  label: "Edit",
  icon: Icons.Edit,
  isAvailable: (_, { self }) => mayRunCommand(self.role, UpdateSpendCommand),
  run: (spend) => {
    spendDialogHandle.openWithPayload({ kind: "edit", spend });
  },
});

export const deleteSpend = defineAction<Spend>({
  label: "Delete",
  icon: Icons.Delete,
  confirm: (spend) => ({
    title: `Delete spend from ${spend.vendor}`,
    description:
      "Budgets no longer count it. Deleted spend is permanently lost.",
    confirmLabel: "Delete spend",
  }),
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteSpendCommand),
  run: async (spend, { pushCommands, exitToast }) => {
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
  },
});

/** The actions on one spend, in the order surfaces show them. */
export const spendActions = [editSpend, deleteSpend] as const;
