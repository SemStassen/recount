import { getRouteApi } from "@tanstack/react-router";

export const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function useWorkspaceId() {
  return workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });
}
