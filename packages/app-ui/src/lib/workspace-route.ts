import { getRouteApi } from "@tanstack/react-router";

export const workspaceRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug"
);
