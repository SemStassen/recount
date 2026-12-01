import { describe, expectTypeOf, it } from "@effect/vitest";
import type { CreateClientCommand } from "@recount/domain/client";
import type { CreateProjectCommand } from "@recount/domain/project";
import type { WorkspaceCommandSchema } from "@recount/kernel";
import { workspaceMembersWith } from "@recount/kernel";

import type { DispatchWithin } from "#command/workspace-server-only-operation";

describe("Dispatch within permissions", () => {
  it("accepts only the Sync Commands that the permissions cover", () => {
    type Dispatched = Parameters<
      DispatchWithin<"manageImports" | "manageProjects">
    >[0];

    expectTypeOf<CreateProjectCommand>().toExtend<Dispatched>();
    expectTypeOf<CreateClientCommand>().not.toExtend<Dispatched>();
  });

  it("takes its permissions only from a Command made by WorkspaceCommand", () => {
    const handWritten = {
      access: workspaceMembersWith("manageClients"),
      rejects: [],
    };

    expectTypeOf<
      typeof CreateClientCommand
    >().toExtend<WorkspaceCommandSchema>();
    expectTypeOf(handWritten).not.toExtend<WorkspaceCommandSchema>();
  });
});
