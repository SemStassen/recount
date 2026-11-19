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

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function useActionContext(): ActionContext {
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);
  const { pushCommands } = usePushCommands();
  const exitToast = useExitToast();
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const registry = useContext(RegistryContext);

  const workspaceId = workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });

  // The same steps as `useAtomSet(mutation, { mode: "promiseExit" })`, with the mount held only
  // while the call runs, because an action has no component to hold it.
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
    pushCommands,
    runMutation,
    exitToast,
    navigate,
    confirm: confirmAction,
  };
}
