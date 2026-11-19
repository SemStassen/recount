import { workspaceRoute } from "#lib/workspace-route.ts";

export function useWorkspaceId() {
  return workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });
}
