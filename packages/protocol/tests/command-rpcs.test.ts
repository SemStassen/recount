import { describe, expect, it } from "@effect/vitest";
import { SyncCommand } from "@recount/domain/sync";
import {
  CommandId,
  generateUuid,
  isUserCommand,
  isWorkspaceCommand,
} from "@recount/kernel";
import { Predicate, Schema } from "effect";

import { AppRpcs } from "#rpc/index.ts";
import { WorkspaceRpcMiddleware } from "#rpc/middleware.ts";
import { CommandOutcome, UnknownRejection } from "#rpc/sync.ts";

import { domainEntryPoints } from "./harness/domain-entry-points.ts";

// An Action RPC submits its Command in an envelope; a User Command RPC submits it bare.
const submittedCommand = (payload: Schema.Top): Schema.Top => {
  if (
    Predicate.hasProperty(payload, "fields") &&
    Predicate.hasProperty(payload.fields, "command") &&
    Schema.isSchema(payload.fields.command)
  ) {
    return payload.fields.command;
  }

  return payload;
};

const commandRpcs = [...AppRpcs.requests.values()].flatMap((rpc) => {
  const command = submittedCommand(rpc.payloadSchema);

  if (!isWorkspaceCommand(command) && !isUserCommand(command)) {
    return [];
  }

  return [{ rpc, command, isEnveloped: command !== rpc.payloadSchema }];
});

const domainCommandTags = Object.values(domainEntryPoints).flatMap((module) =>
  Object.values(module).flatMap((exported) => {
    if (isWorkspaceCommand(exported) || isUserCommand(exported)) {
      return [exported.tag];
    }

    return [];
  })
);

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

  it.each(
    commandRpcs.map(({ rpc, command, isEnveloped }) => [
      rpc._tag,
      rpc,
      command,
      isEnveloped,
    ])
  )(
    "%s is named by its Command, matches its middleware and payload, and declares its errors",
    (_tag, rpc, command, isEnveloped) => {
      expect(rpc._tag).toBe(command.tag);

      const isWorkspace = isWorkspaceCommand(command);

      expect(isEnveloped).toBe(isWorkspace);

      expect(
        [...rpc.middlewares].some(
          (middleware) => middleware.key === WorkspaceRpcMiddleware.key
        )
      ).toBe(isWorkspace);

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
      CommandOutcome.cases.Rejected.make({
        commandId,
        error: new UnknownRejection({ tag: "future/SomeNewRejectionError" }),
      })
    );
  });
});
