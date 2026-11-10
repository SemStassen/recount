import { createFileRoute } from "@tanstack/react-router";

import { EmailCodeFlow } from "#features/auth/email-code-flow.tsx";

export const Route = createFileRoute("/_auth/signup")({
  component: RouteComponent,
});

function RouteComponent() {
  return <EmailCodeFlow intent="signup" />;
}
