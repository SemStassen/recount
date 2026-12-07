import { UserFullName } from "@recount/domain/identity";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Schema } from "effect";

export const Route = createFileRoute("/_authenticated/_profile-complete")({
  beforeLoad: ({ context: { auth }, location }) => {
    if (!Schema.is(UserFullName)(auth.user.name)) {
      throw redirect({ to: "/user", search: { redirect: location.href } });
    }
  },
});
