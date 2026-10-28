import { describe, expect, it } from "@effect/vitest";
import { Effect, Option } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { AvatarOperations } from "../../src/capabilities/avatar/avatar-operations.ts";
import { SetAvatarCommand } from "../../src/capabilities/avatar/commands.ts";
import { FileStorage } from "../../src/file-storage/file-storage.ts";
import { asMember, runtimeTestLayer } from "../harness/runtime.ts";

const pngCommand = (byte: number) =>
  SetAvatarCommand.make({
    image: { bytes: new Uint8Array([byte]), contentType: "image/png" },
  });

describe(AvatarOperations, () => {
  it.effect(
    "stores each new avatar under a new key and deletes the replaced one",
    () =>
      Effect.gen(function* () {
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
        const fileStorage = yield* FileStorage;

        const first = yield* avatarOperations.setWorkspaceAvatar(pngCommand(1));

        const second = yield* avatarOperations.setWorkspaceAvatar(
          pngCommand(2)
        );

        expect(first.avatarKey).not.toBe(second.avatarKey);
        expect(yield* fileStorage.get(first.avatarKey ?? "")).toStrictEqual(
          Option.none()
        );
        expect(yield* fileStorage.get(second.avatarKey ?? "")).toStrictEqual(
          Option.some({ bytes: new Uint8Array([2]), contentType: "image/png" })
        );

        const removed = yield* avatarOperations.setWorkspaceAvatar(
          SetAvatarCommand.make({ image: null })
        );

        expect(removed.avatarKey).toBeNull();
        expect(yield* fileStorage.get(second.avatarKey ?? "")).toStrictEqual(
          Option.none()
        );

        const self = yield* avatarOperations.setSelfAvatar(pngCommand(3));

        expect(self.id).toBe(member.member.id);
        expect(self.avatarKey).not.toBeNull();

        const otherOperations = yield* AvatarOperations.pipe(
          asMember(otherMember)
        );

        const other = yield* otherOperations.setSelfAvatar(
          SetAvatarCommand.make({ image: null })
        );

        expect(other.id).toBe(otherMember.member.id);
        expect(yield* fileStorage.get(self.avatarKey ?? "")).not.toStrictEqual(
          Option.none()
        );
      }).pipe(Effect.provide(runtimeTestLayer))
  );
});
