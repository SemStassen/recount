import { useNavigate } from "@tanstack/react-router";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import type { ActionContext } from "#lib/action.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { useExitToast } from "./use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

export function useActionContext(): ActionContext {
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);
  const { pushCommands } = usePushCommands();
  const exitToast = useExitToast();
  const navigate = useNavigate({ from: "/$workspaceSlug" });

  return { self, pushCommands, exitToast, navigate };
}
