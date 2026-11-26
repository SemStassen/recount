import { describe, expectTypeOf, it } from "@effect/vitest";
import type { Client, CreateClientCommand } from "@recount/domain/client";
import type { CreateProjectCommand } from "@recount/domain/project";
import type { CommandSchema } from "@recount/kernel";
import { workspaceMembersWith } from "@recount/kernel";
import type { Effect } from "effect";

import type { DispatchWithin } from "#command/action-operation";

const createClientWithin = (
  dispatch: DispatchWithin<"manageClients">,
  command: CreateClientCommand
) => dispatch(command);

describe("Dispatch within permissions", () => {
  it("accepts only the Sync Commands that the permissions cover", () => {
    type Dispatched = Parameters<
      DispatchWithin<"manageImports" | "manageProjects">
    >[0];

    expectTypeOf<CreateProjectCommand>().toExtend<Dispatched>();
    expectTypeOf<CreateClientCommand>().not.toExtend<Dispatched>();
  });

  it("answers with the result of the dispatched Command", () => {
    expectTypeOf(createClientWithin).returns.toEqualTypeOf<
      Effect.Effect<Client>
    >();
  });

  it("takes its permissions only from a Command made by WorkspaceCommand", () => {
    const handWritten = {
      access: workspaceMembersWith("manageClients"),
      rejects: [],
    };

    expectTypeOf<typeof CreateClientCommand>().toExtend<CommandSchema>();
    expectTypeOf(handWritten).not.toExtend<CommandSchema>();
  });
});
