import { describe, expect, expectTypeOf, it } from "@effect/vitest";

import { TaggedCommand, TaggedComposition } from "./command.ts";
import type { CompositionDispatch } from "./command.ts";
import { membersWith } from "./permission.ts";

const CreateProjectCommand = TaggedCommand(
  "test/CreateProject",
  {},
  { access: membersWith("manageProjects"), rejects: [] }
);

const CreateClientCommand = TaggedCommand(
  "test/CreateClient",
  {},
  { access: membersWith("manageClients"), rejects: [] }
);

const ImportProjectsCommand = TaggedComposition(
  "test/ImportProjects",
  {},
  {
    access: membersWith("manageImports"),
    parts: [CreateProjectCommand],
    rejects: [],
  }
);

describe(TaggedComposition, () => {
  it("needs its own permissions and those of each part, each once", () => {
    const ImportCommand = TaggedComposition(
      "test/Import",
      {},
      {
        access: membersWith("manageImports", "manageProjects"),
        parts: [CreateProjectCommand, CreateClientCommand],
        rejects: [],
      }
    );

    expect(ImportCommand.access.permissions).toStrictEqual([
      "manageImports",
      "manageProjects",
      "manageClients",
    ]);
  });

  it("dispatches only its parts, and a composition is never a part", () => {
    expectTypeOf<
      Parameters<CompositionDispatch<typeof ImportProjectsCommand>>[0]
    >().toEqualTypeOf<typeof CreateProjectCommand.Type>();

    TaggedComposition(
      "test/Nested",
      {},
      {
        access: membersWith("manageImports"),
        // @ts-expect-error A composition cannot be a part.
        parts: [ImportProjectsCommand],
        rejects: [],
      }
    );
  });
});
