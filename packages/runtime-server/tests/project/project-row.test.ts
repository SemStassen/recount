import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import { Project } from "@recount/project";
import { Effect, Schema } from "effect";

import { ProjectRow, ProjectRowPatch } from "../../src/project/project-row";

const decode = Schema.decodeUnknownSync;
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000001");
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000002");

describe("Project SQL schemas", () => {
  it.effect("decodes and encodes Project rows", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeUnknownEffect(ProjectRow)({
        id: projectId,
        workspaceId,
        name: "Internal",
        isBillable: false,
      });
      const encoded = yield* Schema.encodeEffect(ProjectRow)(
        Project.make(decoded)
      );

      assert.deepStrictEqual(encoded, {
        id: projectId,
        workspaceId,
        name: "Internal",
        isBillable: false,
      });
    })
  );

  it.effect("encodes sparse Project patches", () =>
    Effect.gen(function* () {
      const patch = Project.patch.make({ isBillable: true });
      const encoded = yield* Schema.encodeEffect(ProjectRowPatch)(patch);

      assert.deepStrictEqual(encoded, { isBillable: true });
    })
  );
});
