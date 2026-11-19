import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";

import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";

/** Route guards read the role in `beforeLoad`, so a new role must load the open page again. */
export function useReloadRoutesOnRoleChange() {
  const router = useRouter();
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  useEffect(() => {
    void router.invalidate();
    /* oxlint-disable-next-line react/exhaustive-effect-dependencies -- `role` is the trigger. */
  }, [router, role]);
}
