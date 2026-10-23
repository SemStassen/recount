import { createFileRoute } from "@tanstack/react-router";

import { EmailCodeFlow } from "./-components/email-code-flow.tsx";

export const Route = createFileRoute("/_auth/signup")({
  component: RouteComponent,
});

function RouteComponent() {
  return <EmailCodeFlow intent="signup" />;
}
