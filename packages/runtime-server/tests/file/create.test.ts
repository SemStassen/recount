import { describe, expect, it } from "@effect/vitest";
import { Database, filesTable, workspaceMembersTable } from "@recount/db";
import { CreateFileCommand } from "@recount/domain/file";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import {
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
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
    "refuses a member whose access was revoked before acquiring the Workspace lock",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const fileOperations = yield* FileOperations.pipe(
          asWorkspaceMember(member)
        );

        yield* database.drizzle
          .update(workspaceMembersTable)
          .set({ status: "inactive", role: null })
          .where(eq(workspaceMembersTable.id, member.activeWorkspaceMember.id))
          .execute()
          .pipe(transaction.withTransaction(workspace.id));

        const error = yield* fileOperations
          .create(CreateFileCommand.make({ contentType: "image/png" }))
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(WorkspaceAccessDeniedError);
      }).pipe(
        Effect.provideService(FileStorage, fileStorage),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "returns WorkspaceBusyError when a member's role was promoted before acquiring the Workspace lock",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const fileOperations = yield* FileOperations.pipe(
          asWorkspaceMember(member)
        );

        yield* database.drizzle
          .update(workspaceMembersTable)
          .set({ role: "admin" })
          .where(eq(workspaceMembersTable.id, member.activeWorkspaceMember.id))
          .execute()
          .pipe(transaction.withTransaction(workspace.id));

        const error = yield* fileOperations
          .create(CreateFileCommand.make({ contentType: "image/png" }))
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(WorkspaceBusyError);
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
