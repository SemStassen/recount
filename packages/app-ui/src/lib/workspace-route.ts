import { getRouteApi } from "@tanstack/react-router";

export const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);
