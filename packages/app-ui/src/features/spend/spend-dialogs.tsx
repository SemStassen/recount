import type { Spend, SpendTarget } from "@recount/domain/spend";
import type { SpendId } from "@recount/kernel";
import type { ReactNode } from "react";

import { useDialogHandle } from "#hooks/use-dialog-handle.ts";

import { DeleteSpendDialog } from "./delete-spend-dialog.tsx";
import { SpendDialog } from "./spend-dialog.tsx";
import type { SpendDialogPayload } from "./spend-dialog.tsx";

interface SpendDialogsProps {
  readonly children: (actions: {
    readonly openNewSpend: (target: SpendTarget | null) => void;
    readonly openEditSpend: (spend: Spend) => void;
    readonly openDeleteSpend: (spendId: SpendId) => void;
  }) => ReactNode;
}

export function SpendDialogs({ children }: SpendDialogsProps) {
  const spendDialog = useDialogHandle<SpendDialogPayload>();
  const deleteSpendDialog = useDialogHandle<SpendId>();

  return (
    <>
      {children({
        openNewSpend: (target) => {
          spendDialog.openWithPayload({ kind: "create", target });
        },
        openEditSpend: (spend) => {
          spendDialog.openWithPayload({ kind: "edit", spend });
        },
        openDeleteSpend: (spendId) => {
          deleteSpendDialog.openWithPayload(spendId);
        },
      })}
      <SpendDialog handle={spendDialog} />
      <DeleteSpendDialog handle={deleteSpendDialog} />
    </>
  );
}
