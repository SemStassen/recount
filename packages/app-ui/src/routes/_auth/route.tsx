import { User } from "@recount/domain/identity";
import { Logo } from "@recount/ui/logo";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

import { entryPageStyles } from "#components/entry-page.stylex.ts";

function RouteComponent() {
  return (
    <div {...stylex.props(entryPageStyles.root)}>
      <div {...stylex.props(entryPageStyles.content, styles.content)}>
        <Logo size={80} />
        <Outlet />
      </div>
    </div>
  );
}

const styles = stylex.create({
  content: {
    gap: $spacing[6],
  },
});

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
