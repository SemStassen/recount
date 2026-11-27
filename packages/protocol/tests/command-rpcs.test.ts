import { describe, expect, it } from "@effect/vitest";
import { DeleteActivityCommand } from "@recount/domain/activity";
import { makeCommandEnvelope, SyncCommand } from "@recount/domain/command";
import {
  ActivityId,
  CommandId,
  generateUuid,
  isWorkspaceCommand,
} from "@recount/kernel";
import { Exit, Option, Predicate, Schema } from "effect";

import { AppRpcs } from "#rpc/index.ts";
import { WorkspaceRpcMiddleware } from "#rpc/middleware.ts";
import {
  CommandOutcome,
  maxSyncPushCommands,
  RejectedOutcome,
  SyncRpcs,
  UnknownRejection,
} from "#rpc/sync.ts";

import { domainEntryPoints } from "./harness/domain-entry-points.ts";

// An Action RPC submits its Command in an envelope.
const commandRpcs = [...AppRpcs.requests.values()].flatMap((rpc) => {
  const payload = rpc.payloadSchema;

  if (
    Predicate.hasProperty(payload, "fields") &&
    Predicate.hasProperty(payload.fields, "command") &&
    isWorkspaceCommand(payload.fields.command)
  ) {
    return [{ rpc, command: payload.fields.command }];
  }

  return [];
});

const domainCommandTags = Object.values(domainEntryPoints).flatMap((module) =>
  Object.values(module).flatMap((exported) => {
    if (isWorkspaceCommand(exported)) {
      return [exported.tag];
    }

    return [];
  })
);

const deleteActivities = (count: number) =>
  Array.from({ length: count }, () =>
    makeCommandEnvelope(
      DeleteActivityCommand.make({
        activityId: ActivityId.make(generateUuid()),
      })
    )
  );

const SyncPushPayload = Option.getOrThrow(
  Option.fromNullishOr(SyncRpcs.requests.get("sync/push"))
).payloadSchema;

const errorMembers = (schema: Schema.Top): ReadonlyArray<Schema.Top> => {
  if ("members" in schema && Array.isArray(schema.members)) {
    return schema.members.flatMap((member: Schema.Top) => errorMembers(member));
  }

  return [schema];
};

describe("Command RPCs", () => {
  it("assigns every domain Command once to either SyncCommand or an AppRpcs Action", () => {
    expect(new Set(domainCommandTags).size).toBe(domainCommandTags.length);

    const syncTags = new Set<string>(
      SyncCommand.members.map((command) => command.tag)
    );

    const rpcTags = new Set<string>(commandRpcs.map(({ rpc }) => rpc._tag));

    const unassigned = domainCommandTags.filter(
      (tag) => !syncTags.has(tag) && !rpcTags.has(tag)
    );

    const duplicated = domainCommandTags.filter(
      (tag) => syncTags.has(tag) && rpcTags.has(tag)
    );

    expect(unassigned).toStrictEqual([]);
    expect(duplicated).toStrictEqual([]);
  });

  it.each(commandRpcs.map(({ rpc, command }) => [rpc._tag, rpc, command]))(
    "%s is named by its Command, runs under the Workspace middleware, and declares its errors",
    (_, rpc, command) => {
      expect(rpc._tag).toBe(command.tag);

      expect(
        [...rpc.middlewares].some(
          (middleware) => middleware.key === WorkspaceRpcMiddleware.key
        )
      ).toBe(true);

      expect(new Set(errorMembers(rpc.errorSchema))).toStrictEqual(
        new Set(errorMembers(command.error))
      );
    }
  );

  it("decodes unrecognized future rejection tags in CommandOutcome to UnknownRejection", () => {
    const OutcomeFromJson = Schema.fromJsonString(CommandOutcome);
    const commandId = CommandId.make(generateUuid());

    const decoded = Schema.decodeSync(OutcomeFromJson)(
      `{"_tag":"Rejected","commandId":"${commandId}","error":{"_tag":"future/SomeNewRejectionError","extraField":"ignored"}}`
    );

    expect(decoded).toStrictEqual(
      RejectedOutcome.make({
        commandId,
        error: new UnknownRejection({ tag: "future/SomeNewRejectionError" }),
      })
    );
  });

  it("refuses a push of more Commands than the limit", () => {
    expect(
      Exit.isSuccess(
        Schema.decodeUnknownExit(SyncPushPayload)({
          commands: deleteActivities(maxSyncPushCommands),
        })
      )
    ).toBe(true);
    expect(
      Exit.isFailure(
        Schema.decodeUnknownExit(SyncPushPayload)({
          commands: deleteActivities(maxSyncPushCommands + 1),
        })
      )
    ).toBe(true);
  });

  it("refuses a push that holds one commandId twice", () => {
    const [envelope] = deleteActivities(1);

    expect(
      Exit.isFailure(
        Schema.decodeUnknownExit(SyncPushPayload)({
          commands: [
            envelope,
            {
              commandId: envelope?.commandId,
              command: DeleteActivityCommand.make({
                activityId: ActivityId.make(generateUuid()),
              }),
            },
          ],
        })
      )
    ).toBe(true);
  });
});
