import { createFileRoute } from "@tanstack/react-router";

import { EmailCodeFlow } from "#features/auth/email-code-flow.tsx";

function RouteComponent() {
  return <EmailCodeFlow intent="login" />;
}

export const Route = createFileRoute("/_auth/login")({
  component: RouteComponent,
});
