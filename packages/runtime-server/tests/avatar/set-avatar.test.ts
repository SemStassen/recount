import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { AvatarOperations } from "../../src/capabilities/avatar/avatar-operations.ts";
import { SetAvatarCommand } from "../../src/capabilities/avatar/commands.ts";
import { FileStorage } from "../../src/file-storage/file-storage.ts";
import type { StoredFile } from "../../src/file-storage/file-storage.ts";
import { asMember, runtimeTestLayer } from "../harness/runtime.ts";

const pngCommand = (byte: number) =>
  SetAvatarCommand.make({
    image: { bytes: new Uint8Array([byte]), contentType: "image/png" },
  });

describe(AvatarOperations, () => {
  it.effect(
    "stores each new avatar under a new Workspace key and deletes the replaced one",
    () => {
      const files = new Map<string, StoredFile>();

      const fileStorageLayer = Layer.succeed(
        FileStorage,
        FileStorage.of({
          put: (key, file) =>
            Effect.sync(() => {
              files.set(key, file);
            }),
          get: (key) =>
            Effect.sync(() => Option.fromUndefinedOr(files.get(key))),
          delete: (key) =>
            Effect.sync(() => {
              files.delete(key);
            }),
        })
      );

      return Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const avatarOperations = yield* AvatarOperations.pipe(asMember(member));

        const first = yield* avatarOperations.setWorkspaceAvatar(pngCommand(1));

        const second = yield* avatarOperations.setWorkspaceAvatar(
          pngCommand(2)
        );

        expect(second.avatarKey).toMatch(new RegExp(`^${workspace.id}/`, "u"));
        expect(first.avatarKey).not.toBe(second.avatarKey);
        expect([...files.keys()]).toStrictEqual([second.avatarKey]);
        expect(files.get(second.avatarKey ?? "")).toStrictEqual({
          bytes: new Uint8Array([2]),
          contentType: "image/png",
        });

        const removed = yield* avatarOperations.setWorkspaceAvatar(
          SetAvatarCommand.make({ image: null })
        );

        expect(removed.avatarKey).toBeNull();
        expect(files.size).toBe(0);

        const self = yield* avatarOperations.setSelfAvatar(pngCommand(3));

        expect(self.id).toBe(member.member.id);

        const otherOperations = yield* AvatarOperations.pipe(
          asMember(otherMember)
        );

        const other = yield* otherOperations.setSelfAvatar(
          SetAvatarCommand.make({ image: null })
        );

        expect(other.id).toBe(otherMember.member.id);
        expect([...files.keys()]).toStrictEqual([self.avatarKey]);
      }).pipe(Effect.provide(Layer.merge(runtimeTestLayer, fileStorageLayer)));
    }
  );
});
