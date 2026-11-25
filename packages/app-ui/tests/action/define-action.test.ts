import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { bindAction, defineAction } from "../../src/lib/action.ts";

describe(defineAction, () => {
  it("requires runKey when the subject has no string id and prefixes it with the action id", () => {
    expectTypeOf<
      Parameters<typeof defineAction<{ readonly slug: string }>>[0]["runKey"]
    >().toEqualTypeOf<(subject: { readonly slug: string }) => string>();

    expectTypeOf<
      Parameters<typeof defineAction<{ readonly id: string }>>[0]["runKey"]
    >().toEqualTypeOf<
      ((subject: { readonly id: string }) => string) | undefined
    >();

    const exportWorkspaceAction = defineAction<{ readonly slug: string }>({
      id: "workspace.export",
      label: { short: "Export", full: "Export workspace" },
      icon: Icons.Download,
      isAvailable: () => true,
      runKey: ({ slug }) => slug,
      run: () => Effect.void,
    });

    expect(exportWorkspaceAction.runKey({ slug: "design" })).toBe(
      "workspace.export:design"
    );
  });

  it("reads a fixed label or one made from the subject, and a bound action's from the bound subject", () => {
    const archiveWorkspaceAction = defineAction<{ readonly id: string }>({
      id: "workspace.archive",
      label: { short: "Archive", full: "Archive workspace" },
      icon: Icons.Archive,
      isAvailable: () => true,
      run: () => Effect.void,
    });

    expect(archiveWorkspaceAction.label({ id: "design" })).toStrictEqual({
      short: "Archive",
      full: "Archive workspace",
    });

    const inviteEmailAction = defineAction<{ readonly email: string }>({
      id: "email.invite",
      label: ({ email }) => ({
        short: `Invite ${email}`,
        full: `Invite ${email}`,
      }),
      icon: Icons.Plus,
      isAvailable: () => true,
      runKey: ({ email }) => email,
      run: () => Effect.void,
    });

    expect(
      bindAction(inviteEmailAction, { email: "ada@example.com" }).label(
        undefined
      )
    ).toStrictEqual({
      short: "Invite ada@example.com",
      full: "Invite ada@example.com",
    });
  });
});
