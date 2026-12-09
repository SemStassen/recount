import { User } from "@recount/domain/identity";
import { Logo } from "@recount/ui/logo";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

import {
  AppEntryLayout,
  AppEntryLayoutContent,
} from "#components/app-entry-layout.tsx";

function RouteComponent() {
  return (
    <AppEntryLayout>
      <AppEntryLayoutContent xstyle={styles.content}>
        <Logo size={80} />
        <Outlet />
      </AppEntryLayoutContent>
    </AppEntryLayout>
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
