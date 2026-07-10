import { Button } from "@recount/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_auth/signup")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <>
      <h1>Create your workspace</h1>
      <Button size="xl">Continue with email</Button>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </>
  );
}
