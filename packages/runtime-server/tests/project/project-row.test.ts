import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import { Project } from "@recount/project";
import { DateTime, Effect, Schema } from "effect";

import { ProjectRow, ProjectRowPatch } from "../../src/project/project-row";

const decode = Schema.decodeUnknownSync;
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000001");
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000002");
const archivedAt = DateTime.makeUnsafe("2026-07-20T12:00:00Z");

describe("Project SQL schemas", () => {
  it.effect("decodes and encodes Project rows", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeUnknownEffect(ProjectRow)({
        id: projectId,
        workspaceId,
        name: "Internal",
        isBillable: false,
        archivedAt: DateTime.toDateUtc(archivedAt),
      });
      const encoded = yield* Schema.encodeEffect(ProjectRow)(
        Project.make(decoded)
      );

      assert.deepStrictEqual(decoded.archivedAt, archivedAt);
      assert.instanceOf(encoded.archivedAt, Date);
      assert.strictEqual(
        encoded.archivedAt.getTime(),
        DateTime.toDateUtc(archivedAt).getTime()
      );
    })
  );

  it.effect("encodes sparse Project patches", () =>
    Effect.gen(function* () {
      const patch = Project.patch.make({ archivedAt });
      const encoded = yield* Schema.encodeEffect(ProjectRowPatch)(patch);

      assert.deepStrictEqual(encoded, {
        archivedAt: DateTime.toDateUtc(archivedAt),
      });
    })
  );
});
