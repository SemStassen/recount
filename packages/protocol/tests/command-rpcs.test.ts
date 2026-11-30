import { describe, expect, it } from "@effect/vitest";
import { DeleteActivityCommand } from "@recount/domain/activity";
import { SyncCommand } from "@recount/domain/command";
import {
  ActivityId,
  IdempotencyKey,
  generateUuid,
  isWorkspaceCommand,
} from "@recount/kernel";
import { Exit, Option, Predicate, Schema } from "effect";

import { ActionRpcs, AppRpcs, QueryRpcs } from "#rpc/index.ts";
import { WorkspaceRpcMiddleware } from "#rpc/middleware.ts";
import {
  maxSyncPushCommands,
  RejectedPushOutcome,
  SyncPushOutcome,
  SyncRpcs,
  UnknownRejection,
} from "#rpc/sync.ts";

import { domainEntryPoints } from "./harness/domain-entry-points.ts";

// An Action RPC submits its Command in an envelope.
const commandRpcs = [...ActionRpcs.requests.values()].flatMap((rpc) => {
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
    DeleteActivityCommand.make({
      activityId: ActivityId.make(generateUuid()),
    })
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
  it("assigns every domain Command once to either SyncCommand or ActionRpcs, and keeps QueryRpcs free of Commands", () => {
    expect(new Set(domainCommandTags).size).toBe(domainCommandTags.length);

    const syncTags = new Set<string>(
      SyncCommand.members.map((command) => command.tag)
    );

    const rpcTags = new Set<string>(commandRpcs.map(({ rpc }) => rpc._tag));

    expect(rpcTags.size).toBe(ActionRpcs.requests.size);
    expect(QueryRpcs.requests.has("sync/push")).toBe(false);

    for (const rpc of QueryRpcs.requests.values()) {
      expect(rpcTags.has(rpc._tag)).toBe(false);
    }

    expect(AppRpcs.requests.size).toBe(
      QueryRpcs.requests.size +
        ActionRpcs.requests.size +
        SyncRpcs.requests.size
    );

    const unassigned = domainCommandTags.filter(
      (tag) => !syncTags.has(tag) && !rpcTags.has(tag)
    );

    const duplicated = domainCommandTags.filter(
      (tag) => syncTags.has(tag) && rpcTags.has(tag)
    );

    expect(unassigned).toStrictEqual([]);
    expect(duplicated).toStrictEqual([]);

    const invalidVersioning = [
      ...SyncCommand.members,
      ...commandRpcs.map(({ command: actionCommand }) => actionCommand),
    ].flatMap((command) => {
      if (
        !Number.isInteger(command.resultVersion) ||
        command.resultVersion < 1 ||
        (command.resultVersion > 1 && command.upcastResult === undefined)
      ) {
        return [command.tag];
      }

      return [];
    });

    expect(invalidVersioning).toStrictEqual([]);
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

  it("decodes unrecognized future rejection tags in SyncPushOutcome to UnknownRejection", () => {
    const OutcomeFromJson = Schema.fromJsonString(SyncPushOutcome);

    const decoded = Schema.decodeSync(OutcomeFromJson)(
      `{"_tag":"Rejected","index":0,"error":{"_tag":"future/SomeNewRejectionError","extraField":"ignored"}}`
    );

    expect(decoded).toStrictEqual(
      RejectedPushOutcome.make({
        index: 0,
        error: new UnknownRejection({ tag: "future/SomeNewRejectionError" }),
      })
    );
  });

  it("refuses a push of more Commands than the limit", () => {
    const idempotencyKey = IdempotencyKey.make(generateUuid());

    expect(
      Exit.isSuccess(
        Schema.decodeUnknownExit(SyncPushPayload)({
          idempotencyKey,
          commands: deleteActivities(maxSyncPushCommands),
        })
      )
    ).toBe(true);
    expect(
      Exit.isFailure(
        Schema.decodeUnknownExit(SyncPushPayload)({
          idempotencyKey,
          commands: deleteActivities(maxSyncPushCommands + 1),
        })
      )
    ).toBe(true);
  });
});
