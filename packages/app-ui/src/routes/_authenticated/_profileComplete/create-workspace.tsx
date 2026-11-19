import { createFileRoute } from "@tanstack/react-router";

import { CreateWorkspacePage } from "#features/onboarding/create-workspace-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/create-workspace"
)({
  component: CreateWorkspacePage,
});
