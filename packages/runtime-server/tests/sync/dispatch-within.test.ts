import { describe, expectTypeOf, it } from "@effect/vitest";
import type { CreateClientCommand } from "@recount/domain/client";
import type { CreateProjectCommand } from "@recount/domain/project";

import type { ImportAllProjectsCommand } from "../../src/capabilities/import/commands.ts";
import type { DispatchWithin } from "../../src/sync/command-dispatcher.ts";

describe("Dispatch within a Command", () => {
  it("accepts only the Sync Commands that the Command's permissions cover", () => {
    type Dispatched = Parameters<
      DispatchWithin<typeof ImportAllProjectsCommand>
    >[0];

    expectTypeOf<CreateProjectCommand>().toExtend<Dispatched>();
    expectTypeOf<CreateClientCommand>().not.toExtend<Dispatched>();
  });
});
