import { User } from "@recount/modules/identity";
import { Icons } from "@recount/ui/icons";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

export const Route = createFileRoute("/_auth")({
  validateSearch: (
    search: {
      email?: string | undefined;
    } & SearchSchemaInput
  ) => ({
    email: Schema.decodeUnknownOption(User.fields.email)(search.email).pipe(
      Option.getOrUndefined
    ),
  }),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.content)}>
        <Icons.Logo size={80} />
        <Outlet />
      </div>
    </div>
  );
}

const styles = stylex.create({
  root: {
    paddingBlock: $spacing[12],
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
  content: {
    gap: $spacing[6],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    marginTop: "max(0px, 50svh - 240px)",
  },
});
