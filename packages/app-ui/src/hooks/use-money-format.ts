import { getBillingQuery } from "#atoms/billing.ts";
import { makeMoneyFormat } from "#lib/utils/money-format.ts";

import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

export function useMoneyFormat() {
  const { settings } = useWorkspaceAtomSuspense(getBillingQuery);

  return makeMoneyFormat(settings.currency);
}
