import { createFileRoute } from "@tanstack/react-router";

import { UserSetupPage } from "#features/onboarding/user-setup-page.tsx";

export const Route = createFileRoute("/_authenticated/user")({
  component: UserSetupPage,
});
