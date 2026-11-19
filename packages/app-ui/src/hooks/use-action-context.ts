import { RegistryContext } from "@effect/atom-react";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { useContext } from "react";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { confirmAction } from "#components/confirm-dialog.tsx";
import type { ActionContext, RunMutation } from "#lib/action.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

import { useExitToast } from "./use-exit-toast.ts";
import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";
import { useWorkspace } from "./use-workspace.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function useActionContext(): ActionContext {
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);
  const workspace = useWorkspace();
  const { pushCommands } = usePushCommands();
  const exitToast = useExitToast();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const registry = useContext(RegistryContext);

  const workspaceId = workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });

  const runMutation: RunMutation = async (mutation, payload) => {
    const atom = mutation(workspaceId);
    const unmount = registry.mount(atom);

    registry.set(atom, payload);

    const exit = await Effect.runPromiseExit(
      AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true })
    );

    unmount();

    return exit;
  };

  return {
    self,
    workspace,
    pushCommands,
    runMutation,
    exitToast,
    navigate,
    confirm: confirmAction,
  };
}
