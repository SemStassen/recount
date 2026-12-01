import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { useWorkspaceAtomSuspense } from "#atoms/use-workspace-atom.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";

/** Route guards read the role in `beforeLoad`, so a new role must load the open page again. */
export function useReloadRoutesOnRoleChange() {
  const router = useRouter();
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  useEffect(() => {
    void router.invalidate();
    /* oxlint-disable-next-line react/exhaustive-effect-dependencies -- `role` is the trigger. */
  }, [router, role]);
}
