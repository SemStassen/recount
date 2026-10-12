import {
  layout,
  physical,
  rootRoute,
  route,
} from "@tanstack/virtual-file-routes";

export const routes = rootRoute("__root.tsx", [
  physical("", "_public"),
  layout("_authenticated", "_authenticated/route.tsx", [
    route("/user", "_authenticated/_setup/user.tsx"),
    layout("_profileComplete", "_authenticated/-layouts/profile-complete.tsx", [
      route("/create-workspace", "_authenticated/_setup/create-workspace.tsx"),
      layout("_workspace", "_authenticated/-layouts/workspace-access.tsx", [
        physical("", "_authenticated/_workspace"),
      ]),
    ]),
  ]),
]);
