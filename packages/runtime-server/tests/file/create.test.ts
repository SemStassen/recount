import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database, filesTable } from "@recount/db";
import { CreateFileCommand } from "@recount/domain/file";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { Effect, Exit } from "effect";

import { FileStorage } from "#file-storage";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  decodeResult,
  deliverAs,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const makeFileStorage = () => {
  const signedKeys: Array<string> = [];

  return {
    signedKeys,
    fileStorage: FileStorage.of({
      createSignedUploadUrl: ({ key }) =>
        Effect.sync(() => {
          signedKeys.push(key);

          return `https://uploads.test/${key}`;
        }),
      get: () => Effect.die(new Error("Unexpected file read")),
    }),
  };
};

describe("creating a File", () => {
  it.effect(
    "records it in the Workspace and signs an upload to its key",
    () => {
      const { fileStorage } = makeFileStorage();

      return Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const command = CreateFileCommand.make({
          contentType: "image/webp",
        });

        const { signedUploadUrl } = yield* dispatchAs(member)(command).pipe(
          Effect.flatMap(decodeResult(CreateFileCommand))
        );

        expect(signedUploadUrl).toBe(
          `https://uploads.test/${workspace.id}/${command.fileId}`
        );

        const rows = yield* database.drizzle
          .select()
          .from(filesTable)
          .execute();

        expect(rows).toMatchObject([
          {
            id: command.fileId,
            workspaceId: workspace.id,
            contentType: "image/webp",
          },
        ]);
      }).pipe(
        Effect.provideService(FileStorage, fileStorage),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );

  it.effect(
    "delivered again, returns the first upload URL without signing or storing again",
    () => {
      const { fileStorage, signedKeys } = makeFileStorage();

      return Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const envelope = WorkspaceCommandEnvelope.make({
          command: CreateFileCommand.make({ contentType: "image/png" }),
        });

        const first = yield* deliverAs(member)(envelope);
        const retry = yield* deliverAs(member)(envelope);

        expect(retry).toStrictEqual(first);
        expect(signedKeys).toHaveLength(1);
        expect(
          yield* database.drizzle.select().from(filesTable).execute()
        ).toHaveLength(1);
        expect(
          yield* database.drizzle.select().from(commandLogTable).execute()
        ).toHaveLength(1);
      }).pipe(
        Effect.provideService(FileStorage, fileStorage),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );

  it.effect("cannot be used as another Workspace's logo", () => {
    const { fileStorage } = makeFileStorage();

    return Effect.gen(function* () {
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
        contentType: "image/png",
      });

      yield* dispatchAs(member)(command);

      const exit = yield* dispatchAs(otherWorkspaceMember)(
        UpdateWorkspaceCommand.make({
          patch: { logoFileId: command.fileId },
        })
      ).pipe(Effect.exit);

      expect(Exit.hasDies(exit)).toBe(true);
    }).pipe(
      Effect.provideService(FileStorage, fileStorage),
      Effect.provide(pgliteRuntimeTestLayer)
    );
  });
});
