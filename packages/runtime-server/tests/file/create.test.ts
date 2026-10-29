import { describe, expect, it } from "@effect/vitest";
import { Database, filesTable } from "@recount/db";
import {
  UpdateWorkspaceCommand,
  WorkspaceOperations,
  WorkspacePatch,
} from "@recount/domain/workspace";
import { Effect, Exit } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  CreateFileCommand,
  FileOperations,
} from "../../src/capabilities/file/index.ts";
import { FileStorage } from "../../src/file-storage/file-storage.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const fileStorage = FileStorage.of({
  createSignedUploadUrl: ({ key }) =>
    Effect.succeed(`https://uploads.test/${key}`),
  get: () => Effect.die(new Error("Unexpected file read")),
});

describe("creating a File", () => {
  it.effect("records it in the Workspace and signs an upload to its key", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const file = yield* FileOperations.pipe(
        Effect.flatMap((fileOperations) =>
          fileOperations.create(
            CreateFileCommand.make({ contentType: "image/webp" })
          )
        ),
        asMember(member)
      );

      expect(file.signedUploadUrl).toBe(
        `https://uploads.test/${workspace.id}/${file.id}`
      );
      expect(
        yield* database.drizzle.select().from(filesTable).execute()
      ).toMatchObject([
        { id: file.id, workspaceId: workspace.id, contentType: "image/webp" },
      ]);
    }).pipe(
      Effect.provideService(FileStorage, fileStorage),
      Effect.provide(pgliteRuntimeTestLayer)
    )
  );

  it.effect("cannot be used as another Workspace's logo", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const otherWorkspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const otherMember = yield* seedUserWithWorkspaceMembership({
        workspace: otherWorkspace,
        role: "owner",
      });

      const file = yield* FileOperations.pipe(
        Effect.flatMap((fileOperations) =>
          fileOperations.create(
            CreateFileCommand.make({ contentType: "image/png" })
          )
        ),
        asMember(member)
      );

      const exit = yield* WorkspaceOperations.pipe(
        Effect.flatMap((workspaceOperations) =>
          workspaceOperations.update(
            UpdateWorkspaceCommand.make({
              input: { patch: WorkspacePatch.make({ logoFileId: file.id }) },
            })
          )
        ),
        asMember(otherMember),
        Effect.exit
      );

      expect(Exit.hasDies(exit)).toBe(true);
    }).pipe(
      Effect.provideService(FileStorage, fileStorage),
      Effect.provide(pgliteRuntimeTestLayer)
    )
  );
});
