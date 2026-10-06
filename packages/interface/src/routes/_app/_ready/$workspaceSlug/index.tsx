import { createFileRoute } from "@tanstack/react-router";

import { TimeTrackingPage } from "#features/time-tracking/time-tracking-page.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/")({
  component: TimeTrackingPage,
});
