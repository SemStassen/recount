import { Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";

import { useWorkspacePermission } from "./use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

/** Billing for a form that edits rates: none unless the signed-in Workspace Member may manage billing. */
export function useEditableBilling() {
  const viewableBilling = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const canManageBilling = useWorkspacePermission("manageBilling");

  return canManageBilling ? viewableBilling : Option.none();
}
