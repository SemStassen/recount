import { describe, expect, it } from "@effect/vitest";
import { Database, filesTable } from "@recount/db";
import {
  CreateFileCommand,
  FileAlreadyExistsError,
} from "@recount/domain/file";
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
        contentType: "image/webp",
      });

      const { signedUploadUrl } = yield* FileOperations.pipe(
        Effect.flatMap((fileOperations) => fileOperations.create(command)),
        asWorkspaceMember(member)
      );

      expect(signedUploadUrl).toBe(
        `https://uploads.test/${workspace.id}/${command.fileId}`
      );
      const rows = yield* database.drizzle.select().from(filesTable).execute();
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
    )
  );

  it.effect(
    "mints a fresh upload URL on a same-Workspace retry and refuses mismatched or cross-Workspace fileId reuse",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();
        const otherWorkspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace: otherWorkspace,
          role: "member",
        });

        const command = CreateFileCommand.make({
          contentType: "image/png",
        });

        const first = yield* FileOperations.pipe(
          Effect.flatMap((fileOperations) => fileOperations.create(command)),
          asWorkspaceMember(member)
        );

        const retry = yield* FileOperations.pipe(
          Effect.flatMap((fileOperations) => fileOperations.create(command)),
          asWorkspaceMember(member)
        );

        expect(retry.signedUploadUrl).toBe(first.signedUploadUrl);

        const rows = yield* database.drizzle
          .select()
          .from(filesTable)
          .execute();

        expect(rows).toHaveLength(1);

        const differentContentType = yield* FileOperations.pipe(
          Effect.flatMap((fileOperations) =>
            fileOperations.create(
              CreateFileCommand.make({
                fileId: command.fileId,
                contentType: "image/webp",
              })
            )
          ),
          asWorkspaceMember(member),
          Effect.flip
        );

        expect(differentContentType).toStrictEqual(
          new FileAlreadyExistsError({ fileId: command.fileId })
        );

        const crossWorkspace = yield* FileOperations.pipe(
          Effect.flatMap((fileOperations) => fileOperations.create(command)),
          asWorkspaceMember(otherMember),
          Effect.flip
        );

        expect(crossWorkspace).toStrictEqual(
          new FileAlreadyExistsError({ fileId: command.fileId })
        );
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
        contentType: "image/png",
      });

      yield* FileOperations.pipe(
        Effect.flatMap((fileOperations) => fileOperations.create(command)),
        asWorkspaceMember(member)
      );

      const exit = yield* dispatchAs(otherWorkspaceMember)(
        UpdateWorkspaceCommand.make({
          patch: { logoFileId: command.fileId },
        })
      ).pipe(Effect.exit);

      expect(Exit.hasDies(exit)).toBe(true);
    }).pipe(
      Effect.provideService(FileStorage, fileStorage),
      Effect.provide(pgliteRuntimeTestLayer)
    )
  );
});
