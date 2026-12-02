import { Icons } from "@recount/ui/icons";

import { defineAction } from "#action/action.ts";
import { navigateTo } from "#runtime/ui-services.ts";

export const createWorkspaceAction = defineAction({
  id: "workspace.create",
  label: "New workspace",
  icon: Icons.Plus,
  isAvailable: () => true,
  run: () => navigateTo({ to: "/create-workspace" }),
});
