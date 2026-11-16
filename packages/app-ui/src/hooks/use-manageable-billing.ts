import { Option } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";

import { useWorkspacePermission } from "./use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

export function useManageableBilling() {
  const viewableBilling = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const canManageBilling = useWorkspacePermission("manageBilling");

  return canManageBilling ? viewableBilling : Option.none();
}
