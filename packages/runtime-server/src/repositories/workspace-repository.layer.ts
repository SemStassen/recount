import { RepositoryError, WorkspaceId } from "@recount/core";
import { Workspace, WorkspaceRepository } from "@recount/workspace";
import {
  createInsertSchema,
  createSelectSchema,
} from "drizzle-orm/effect-schema";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { Database } from "../../../db/src/client.js";
import { workspacesTable } from "../../../db/src/schema/workspace.js";

const WorkspaceSelect = createSelectSchema(workspacesTable, {
  id: WorkspaceId,
});
const WorkspaceInsert = createInsertSchema(workspacesTable);

const workspaceFromSelect = (workspaceSelect: typeof WorkspaceSelect.Type) =>
  Workspace.entity.makeEffect(workspaceSelect);

export const workspaceRepositoryLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const db = yield* Database;

    const insertWorkspace = SqlSchema.findOne({
      Request: WorkspaceInsert,
      Result: WorkspaceSelect,
      execute: (data) =>
        db.drizzle.insert(workspacesTable).values(data).returning(),
    });

    return WorkspaceRepository.of({
      insert: (workspace) =>
        insertWorkspace(workspace).pipe(
          Effect.flatMap(workspaceFromSelect),
          Effect.mapError((e) => new RepositoryError({ cause: e }))
        ),
    });
  })
);
