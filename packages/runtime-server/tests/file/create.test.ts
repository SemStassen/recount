import { describe, expect, it } from "@effect/vitest";
import { Database, filesTable } from "@recount/db";
import { CreateFileCommand } from "@recount/domain/file";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { Effect, Exit } from "effect";

import { FileStorage } from "#file-storage";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { FileOperations } from "../../src/capabilities/file/index.ts";
import {
  asWorkspaceMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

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

      const command = CreateFileCommand.make({
        input: { contentType: "image/webp" },
      });

      const { signedUploadUrl } = yield* FileOperations.pipe(
        Effect.flatMap((fileOperations) => fileOperations.create(command)),
        asWorkspaceMember(member)
      );

      expect(signedUploadUrl).toBe(
        `https://uploads.test/${workspace.id}/${command.input.id}`
      );
      const rows = yield* database.drizzle.select().from(filesTable).execute();
      expect(rows).toMatchObject([
        {
          id: command.input.id,
          workspaceId: workspace.id,
          contentType: "image/webp",
        },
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

      const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace: otherWorkspace,
        role: "owner",
      });

      const command = CreateFileCommand.make({
        input: { contentType: "image/png" },
      });

      yield* FileOperations.pipe(
        Effect.flatMap((fileOperations) => fileOperations.create(command)),
        asWorkspaceMember(member)
      );

      const exit = yield* dispatchAs(otherWorkspaceMember)(
        UpdateWorkspaceCommand.make({
          input: { patch: { logoFileId: command.input.id } },
        })
      ).pipe(Effect.exit);

      expect(Exit.hasDies(exit)).toBe(true);
    }).pipe(
      Effect.provideService(FileStorage, fileStorage),
      Effect.provide(pgliteRuntimeTestLayer)
    )
  );
});
