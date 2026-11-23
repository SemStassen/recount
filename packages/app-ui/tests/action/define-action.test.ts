import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { defineAction } from "../../src/lib/action.ts";
import type { ActionRun } from "../../src/lib/action.ts";

type ActionRunDefinition = Parameters<typeof defineAction>[0]["run"];

describe(defineAction, () => {
  it("takes run only as a generator", () => {
    expectTypeOf<() => ActionRun>().not.toExtend<ActionRunDefinition>();
  });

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
      *run() {
        yield* Effect.void;
      },
    });

    expect(exportWorkspaceAction.runKey({ slug: "design" })).toBe(
      "workspace.export:design"
    );
  });
});
