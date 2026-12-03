import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";

/** Route guards read the role in `beforeLoad`, so a new role must load the open page again. */
export function useReloadRoutesOnRoleChange() {
  const router = useRouter();
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);

  useEffect(() => {
    void router.invalidate();
    /* oxlint-disable-next-line react/exhaustive-effect-dependencies -- `role` is the trigger. */
  }, [router, role]);
}
