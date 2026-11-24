import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, Schema } from "effect";

import { VerifiedWorkspaceActor } from "./actors.ts";
import {
  getCommandMetadata,
  makeCommandOperation,
  UserCommand,
  WorkspaceCommand,
} from "./command.ts";
import { WorkspaceId, WorkspaceMemberId } from "./ids.ts";
import { AuthorizationError, workspaceMembersWith } from "./permission.ts";
import { generateUuid } from "./utils.ts";

class SampleNotFoundError extends Schema.TaggedError<SampleNotFoundError>()(
  "sample/SampleNotFoundError",
  {}
) {}

const UpdateSampleCommand = WorkspaceCommand(
  "sample/UpdateSample",
  { value: Schema.String },
  {
    access: workspaceMembersWith("manageProjects"),
    rejects: [SampleNotFoundError],
  }
);

const RunUserActionCommand = UserCommand(
  "sample/RunUserAction",
  { value: Schema.String },
  { rejects: [SampleNotFoundError] }
);

describe(getCommandMetadata, () => {
  it("preserves metadata across annotate and check combinators", () => {
    const AnnotatedWorkspaceCommand = UpdateSampleCommand.annotate({
      description: "Annotated workspace command",
    });

    const CheckedWorkspaceCommand = AnnotatedWorkspaceCommand.check(
      Schema.makeFilter(({ value }) => value.length > 0)
    );

    const ReannotatedWorkspaceCommand = CheckedWorkspaceCommand.annotate({
      title: "Checked and reannotated",
    });

    const CheckedUserCommand = RunUserActionCommand.check(
      Schema.makeFilter(({ value }) => value.length > 0)
    );

    expect(getCommandMetadata(UpdateSampleCommand)?.tag).toBe(
      "sample/UpdateSample"
    );
    expect(getCommandMetadata(AnnotatedWorkspaceCommand)?.tag).toBe(
      "sample/UpdateSample"
    );
    expect(getCommandMetadata(CheckedWorkspaceCommand)?.tag).toBe(
      "sample/UpdateSample"
    );
    expect(getCommandMetadata(ReannotatedWorkspaceCommand)?.tag).toBe(
      "sample/UpdateSample"
    );
    expect(getCommandMetadata(CheckedUserCommand)?.tag).toBe(
      "sample/RunUserAction"
    );
    expect(
      getCommandMetadata(Schema.TaggedStruct("plain/Struct", {}))
    ).toBeUndefined();
  });
});

describe(makeCommandOperation, () => {
  it.effect(
    "authorizes against VerifiedWorkspaceActor when a transaction verified a newer role",
    () =>
      Effect.gen(function* () {
        const workspaceId = WorkspaceId.make(generateUuid());
        const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

        const staleAdminActor = {
          workspaceId,
          workspaceMemberId,
          role: "admin" as const,
        };

        const demotedMemberActor = {
          workspaceId,
          workspaceMemberId,
          role: "member" as const,
        };

        const operation = makeCommandOperation(
          UpdateSampleCommand,
          staleAdminActor,
          ({ value }) => Effect.succeed(value)
        );

        const command = UpdateSampleCommand.make({ value: "ok" });

        const allowed = yield* operation(command);
        expect(allowed).toBe("ok");

        const refused = yield* operation(command).pipe(
          Effect.provideService(
            VerifiedWorkspaceActor,
            Option.some(demotedMemberActor)
          ),
          Effect.flip
        );

        expect(refused).toBeInstanceOf(AuthorizationError);
      })
  );
});
