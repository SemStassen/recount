import { createFileRoute } from "@tanstack/react-router";

import { SpendPage } from "#features/budgets/spend-page.tsx";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/spend/"
)({
  beforeLoad: requireWorkspacePermission("manageBilling"),
  component: SpendPage,
});
